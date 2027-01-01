import type { Client } from 'pg'
import { snapshotSchema, specs } from './snapshot.ts'
import type { SwingweightReviews } from './swingweight.ts'

// Private, local factual review only. No images, prices, staging payloads or raw source text.
// The independent public exporter continues to require the restricted snapshot role.
export async function readLocalReview(db:Client, reviews:SwingweightReviews = []) {
  await db.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY')
  try {
    const rows = await db.query(`
      SELECT e.edition_id, e.variant_id, b.name AS brand, f.name AS family, v.name AS model,
        e.color, e.release_year, e.edition_name, e.limited_status, c.field, c.condition,
        c.raw_value, c.raw_unit, c.row_id, c.item_key, s.url, s.credit
      FROM edition e
      JOIN variant v USING(variant_id)
      JOIN generation g USING(generation_id)
      JOIN family f USING(family_id)
      JOIN brand b USING(brand_id)
      JOIN catalogue.latest ed ON ed.scope='edition' AND ed.edition_id=e.edition_id AND ed.decision='approved'
      JOIN edition_claim ec ON ec.edition_id=e.edition_id
      JOIN catalogue.latest link ON link.scope='claim' AND link.edition_id=e.edition_id
          AND link.claim_id=ec.claim_id AND link.decision='approved'
      JOIN claim c ON c.claim_id=ec.claim_id
      JOIN staging_row r ON r.row_id=c.row_id AND r.match_status='matched'
      JOIN import_batch batch ON batch.batch_id=r.batch_id AND batch.status='accepted'
      JOIN source s ON s.source_id=batch.source_id AND s.usage='candidate'
          AND s.rights_status IN ('pending','allowed')
      WHERE c.field IN ('identity','product_code','alias','head_size','weight','balance','length',
                         'swingweight','stiffness','beam','mains','crosses')
        AND CASE WHEN c.field='identity' THEN c.raw_value::jsonb = jsonb_build_object(
          'brandSlug',b.slug,'brand',b.name,'family',f.name,'generation',g.label,
          'variantKey',v.variant_key,'model',v.name,'color',e.color,'releaseYear',e.release_year,
          'editionName',e.edition_name,'limitedStatus',e.limited_status)
          ELSE true END
      ORDER BY e.edition_id,c.claim_id`)
    const editions = []
    for (const facts of Map.groupBy(rows.rows,row=>row.edition_id).values()) {
      const e = facts.find(f=>f.field==='identity')
      if (!e) continue
      const pairs = facts.filter(f=>f.field==='mains').flatMap(m=>{
        const x = facts.find(f=>f.field==='crosses' && f.row_id===m.row_id && f.item_key===m.item_key)
        return x ? [{...m,field:'pattern',raw_value:m.raw_value+'x'+x.raw_value}] : []
      })
      editions.push({
        editionId:e.edition_id,variantId:e.variant_id,brand:e.brand,family:e.family,model:e.model,
        color:e.color,releaseYear:e.release_year,editionName:e.edition_name,limitedStatus:e.limited_status,
        source:{url:e.url,credit:e.credit},...specs([...facts,...pairs],reviews),images:[],price:null,
      })
    }
    const snapshot = snapshotSchema.parse({schemaVersion:1,editions})
    await db.query('COMMIT')
    return snapshot
  } catch (error) {
    await db.query('ROLLBACK')
    throw error
  }
}
