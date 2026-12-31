import type { Client } from 'pg'
import { parseBatch, type Claim } from './input.ts'

export async function transaction<T>(client: Client, action: () => Promise<T>) {
  await client.query('BEGIN')
  try {
    const result = await action()
    await client.query('COMMIT')
    return result
  } catch (error) {
    await client.query('ROLLBACK')
    throw error
  }
}

function values(c: Claim) {
  const raw = 'value' in c ? (c.field === 'identity' ? JSON.stringify(c.value) : String(c.value)) : null
  const obs = 'unit' in c ? c : undefined
  const price = c.field === 'launch_price' ? c : undefined
  const rate = c.field === 'fx_rate' ? c : undefined
  return [c.item,c.field,raw,obs?.unit,obs?.condition ?? 'unknown',obs?.statistic,obs?.method,obs?.sample,
    'country' in c ? c.country : null, price?.amount ?? rate?.amount,price?.currency ?? rate?.currency,
    price?.priceType,price?.priceYear,price?.taxBasis,'date' in c ? c.date : null,rate?.quoteCurrency,rate?.quantity]
}

export async function importBatch(client: Client, input: unknown) {
  const {source: s, rows, hash} = parseBatch(input)
  return transaction(client, async () => {
    await client.query(`INSERT INTO source (intake_key,usage,publisher,source_kind,url,version,credit)
      VALUES ($1,$2,$3,$4,$5,$6,$7) ON CONFLICT (intake_key) DO NOTHING`,
      [s.key,s.usage,s.publisher,s.kind,s.url,s.version,s.credit])
    const source = await client.query(`SELECT source_id FROM source
      WHERE intake_key=$1 AND usage=$2 AND publisher=$3 AND source_kind=$4 AND url=$5
        AND version=$6 AND credit IS NOT DISTINCT FROM $7 FOR UPDATE`,
      [s.key,s.usage,s.publisher,s.kind,s.url,s.version,s.credit])
    if (!source.rowCount) throw new Error('Source key already has different metadata')
    const sourceId: string = source.rows[0].source_id
    const batch = await client.query(`INSERT INTO import_batch(source_id,content_hash)
      VALUES ($1,$2) ON CONFLICT (source_id,content_hash) DO NOTHING RETURNING batch_id`, [sourceId,hash])
    if (!batch.rowCount) {
      const prior = await client.query('SELECT batch_id FROM import_batch WHERE source_id=$1 AND content_hash=$2',[sourceId,hash])
      return {sourceId, batchId: prior.rows[0].batch_id as string, duplicate:true}
    }
    const batchId: string = batch.rows[0].batch_id
    for (const row of rows) {
      const staged = await client.query(`INSERT INTO staging_row(batch_id,locator,raw_record)
        VALUES ($1,$2,$3) RETURNING row_id`, [batchId,row.locator,row])
      for (const c of row.claims) {
        await client.query(`INSERT INTO claim(row_id,item_key,field,raw_value,raw_unit,condition,statistic,
          method,sample,country_code,amount,currency,price_type,price_year,tax_basis,observed_on,quote_currency,quantity)
          VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18)`,
          [staged.rows[0].row_id,...values(c)])
      }
    }
    return {sourceId,batchId,duplicate:false}
  })
}
