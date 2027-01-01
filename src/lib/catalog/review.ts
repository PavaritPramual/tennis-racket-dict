import type { Client, QueryResult } from 'pg'
import { z } from 'zod'
import { identity, label } from './input.ts'
import { transaction } from './import.ts'

// PostgreSQL bigint IDs travel as decimal strings, including in review files.
const id = z.string().regex(/^[1-9][0-9]{0,18}$/)
const decision = z.enum(['approved','pending','rejected'])
const rights = z.enum(['allowed','pending','restricted'])
export const assetPath = z.string().regex(/^\/images\/rackets\/[a-zA-Z0-9_-]+\.(webp|png|jpg|avif)$/)
const action = z.discriminatedUnion('type', [
  z.strictObject({ type:z.literal('rights'), sourceId:id, status:rights }),
  z.strictObject({ type:z.literal('batch'), batchId:id, status:z.enum(['accepted','rejected','staged']) }),
  z.strictObject({ type:z.literal('row'), rowId:id, status:z.enum(['ambiguous','rejected','matched','pending']) }),
  z.strictObject({ type:z.literal('create'), claimId:id }),
  z.strictObject({ type:z.literal('claim'), editionId:id, claimId:id, decision }),
  z.strictObject({ type:z.literal('edition'), editionId:id, decision, publicExport:z.boolean() }),
  z.strictObject({ type:z.literal('price'), editionId:id, claimId:id, decision }),
  z.strictObject({ type:z.literal('image'), editionId:id, sourceId:id, path:assetPath, alt:label }),
  z.strictObject({ type:z.literal('asset'), assetId:id, permission:rights, decision }),
])
const review = z.strictObject({ reviewer:label, reason:label, actions:z.array(action).min(1) })

function one(result: QueryResult) {
  if (result.rowCount !== 1) throw new Error('Missing or inconsistent review target')
  return result.rows[0]!
}

async function createEdition(db: Client, claimId: string): Promise<string> {
  const row = one(await db.query(`SELECT raw_value FROM claim
    WHERE claim_id=$1 AND field='identity' FOR UPDATE`,[claimId]))
  const value = identity.parse(JSON.parse(row.raw_value))
  if ((await db.query('SELECT FROM edition_claim WHERE claim_id=$1',[claimId])).rowCount) {
    throw new Error('Identity claim already linked')
  }
  const brand = one(await db.query(`INSERT INTO brand(slug,name) VALUES ($1,$2)
    ON CONFLICT (slug) DO UPDATE SET name=EXCLUDED.name WHERE brand.name=EXCLUDED.name
    RETURNING brand_id`,[value.brandSlug,value.brand]))
  const family = one(await db.query(`INSERT INTO family(brand_id,name) VALUES ($1,$2)
    ON CONFLICT (brand_id,name) DO UPDATE SET name=EXCLUDED.name RETURNING family_id`,
    [brand.brand_id,value.family]))
  const generation = one(await db.query(`INSERT INTO generation(family_id,label) VALUES ($1,$2)
    ON CONFLICT (family_id,label) DO UPDATE SET label=EXCLUDED.label RETURNING generation_id`,
    [family.family_id,value.generation]))
  const variant = one(await db.query(`INSERT INTO variant(generation_id,variant_key,name) VALUES ($1,$2,$3)
    ON CONFLICT (generation_id,variant_key) DO UPDATE SET name=EXCLUDED.name WHERE variant.name=EXCLUDED.name
    RETURNING variant_id`,[generation.generation_id,value.variantKey,value.model]))
  const edition = one(await db.query(`INSERT INTO edition(variant_id,release_year,color,edition_name,limited_status)
    SELECT $1::bigint,$2::smallint,$3::text,$4::text,$5::text WHERE NOT EXISTS (
      SELECT FROM edition WHERE variant_id=$1 AND release_year IS NOT DISTINCT FROM $2::smallint
        AND color=$3 AND edition_name IS NOT DISTINCT FROM $4::text AND limited_status=$5
    ) RETURNING edition_id`,[variant.variant_id,value.releaseYear,value.color,value.editionName,value.limitedStatus]))
  return edition.edition_id
}

export async function reviewEvidence(db: Client, input: unknown) {
  const parsed = review.safeParse(input)
  if (!parsed.success) throw new Error('Invalid review at ' + parsed.error.issues[0]?.path.join('.'))
  const {reviewer,reason,actions} = parsed.data
  return transaction(db, async () => {
    const created: {editionId?:string,assetId?:string}[] = []
    for (const a of actions) {
      switch (a.type) {
        case 'rights':
          one(await db.query('UPDATE source SET rights_status=$2 WHERE source_id=$1 RETURNING source_id',[a.sourceId,a.status]))
          break
        case 'batch':
          one(await db.query('UPDATE import_batch SET status=$2 WHERE batch_id=$1 RETURNING batch_id',[a.batchId,a.status]))
          break
        case 'row':
          one(await db.query('UPDATE staging_row SET match_status=$2 WHERE row_id=$1 RETURNING row_id',[a.rowId,a.status]))
          break
        case 'create':
        case 'claim': {
          const eid = a.type === 'create' ? await createEdition(db,a.claimId) : a.editionId
          if (a.type === 'create') created.push({editionId:eid})
          await db.query('INSERT INTO edition_claim VALUES ($1,$2) ON CONFLICT DO NOTHING',[eid,a.claimId])
          await db.query(`INSERT INTO review_event(scope,edition_id,claim_id,decision,reviewer,reason)
            VALUES ('claim',$1,$2,$3,$4,$5)`,[eid,a.claimId,a.type === 'create' ? 'pending' : a.decision,reviewer,reason])
          break
        }
        case 'edition':
          if (a.publicExport && a.decision !== 'approved') throw new Error('Approval required for publication')
          one(await db.query('UPDATE edition SET public_export=$2 WHERE edition_id=$1 RETURNING edition_id',[a.editionId,a.publicExport]))
          await db.query(`INSERT INTO review_event(scope,edition_id,decision,reviewer,reason)
            VALUES ('edition',$1,$2,$3,$4)`,[a.editionId,a.decision,reviewer,reason])
          break
        case 'price':
          if (a.decision === 'approved') {
            one(await db.query(`INSERT INTO launch_price(edition_id,price_claim_id)
              SELECT $1,claim_id FROM claim WHERE claim_id=$2 AND field='launch_price' AND currency='USD'
              ON CONFLICT (edition_id) DO UPDATE SET price_claim_id=EXCLUDED.price_claim_id,
                date_claim_id=NULL, rate_claim_id=NULL RETURNING edition_id`,[a.editionId,a.claimId]))
          }
          await db.query(`INSERT INTO review_event(scope,edition_id,claim_id,decision,reviewer,reason)
            VALUES ('price',$1,$2,$3,$4,$5)`,[a.editionId,a.claimId,a.decision,reviewer,reason])
          break
        case 'image': {
          const asset = one(await db.query(`INSERT INTO asset(edition_id,source_id,path,alt)
            VALUES ($1,$2,$3,$4) RETURNING asset_id`,[a.editionId,a.sourceId,a.path,a.alt]))
          created.push({assetId:asset.asset_id})
          break
        }
        case 'asset':
          one(await db.query('UPDATE asset SET permission=$2 WHERE asset_id=$1 RETURNING asset_id',[a.assetId,a.permission]))
          await db.query(`INSERT INTO review_event(scope,asset_id,decision,reviewer,reason)
            VALUES ('asset',$1,$2,$3,$4)`,[a.assetId,a.decision,reviewer,reason])
          break
      }
    }
    return {actions:actions.length,created}
  })
}

export async function inspectQueue(db: Client) {
  return (await db.query(`SELECT s.source_id, s.intake_key, s.usage, s.rights_status, b.batch_id,
    b.status, r.row_id, r.locator, r.match_status, c.claim_id, c.item_key, c.field,
      ec.edition_id, latest.decision,
      CASE WHEN c.field='swingweight' THEN json_build_object(
        'url',s.url,'value',c.raw_value,'unit',c.raw_unit,'condition',c.condition,
        'method',c.method,'sample',c.sample,'statistic',c.statistic) END AS swingweight
    FROM source s JOIN import_batch b USING(source_id) JOIN staging_row r USING(batch_id)
    JOIN claim c USING(row_id) LEFT JOIN edition_claim ec USING(claim_id)
    LEFT JOIN LATERAL (SELECT decision FROM review_event e
      WHERE scope='claim' AND e.edition_id=ec.edition_id AND e.claim_id=c.claim_id
      ORDER BY reviewed_at DESC,event_id DESC LIMIT 1) latest ON true
    ORDER BY c.claim_id,ec.edition_id`)).rows
}
