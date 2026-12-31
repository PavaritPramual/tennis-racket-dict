import { index } from '../../../site/data.ts'

export function GET() {
  return Response.json(index)
}
