import Anthropic from '@anthropic-ai/sdk'
import { Client } from '@notionhq/client'
import { NextRequest, NextResponse } from 'next/server'

const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY })
const notion = new Client({ auth: process.env.NOTION_API_KEY })
const NOTION_DATABASE_ID = process.env.NOTION_DATABASE_ID!

async function getAddressFromCoords(lat: number, lng: number): Promise<string> {
  try {
    const res = await fetch(
      `https://nominatim.openstreetmap.org/reverse?lat=${lat}&lon=${lng}&format=json&accept-language=ja`,
      { headers: { 'User-Agent': 'camera-app/1.0' } }
    )
    const data = await res.json()
    if (data.address) {
      const a = data.address
      const parts = [a.city || a.town || a.village, a.state, a.country].filter(Boolean)
      return parts.join(', ')
    }
    return `${lat}, ${lng}`
  } catch {
    return `${lat}, ${lng}`
  }
}

function getMediaType(base64: string): 'image/jpeg' | 'image/png' | 'image/gif' | 'image/webp' {
  if (base64.startsWith('data:image/png')) return 'image/png'
  if (base64.startsWith('data:image/gif')) return 'image/gif'
  if (base64.startsWith('data:image/webp')) return 'image/webp'
  return 'image/jpeg'
}

export async function POST(request: NextRequest) {
  const { image, location } = await request.json()
  const locationText = location ? `撮影場所の緯度: ${location.lat}, 経度: ${location.lng}` : '位置情報なし'
  const mediaType = getMediaType(image)

  const message = await anthropic.messages.create({
    model: 'claude-sonnet-4-5',
    max_tokens: 2048,
    messages: [
      {
        role: 'user',
        content: [
          {
            type: 'image',
            source: { type: 'base64', media_type: mediaType, data: image.replace(/^data:image\/\w+;base64,/, '') },
          },
          {
            type: 'text',
            text: `あなたはプロダクトデザイン・カースタイリングの専門家です。この画像の造形を分析してください。${locationText}\n\n以下の形式でJSONのみ返してください。他の文字は含めないでください。\n\n{"concept":"この造形を象徴する1つの強いコンセプトワード（例：機能主義ミニマリズム・ウェッジダイナミクス・オーガニックテンション）","proportion":"プロポーションの分析を2文で","character_line":"キャラクターラインの分析を2文で","surface":"サーフェスの分析を2文で","edge":"エッジ処理の分析を2文で","design_language":"デザイン言語の分析を2文で","keywords":["キーワード1","キーワード2","キーワード3","キーワード4","キーワード5"],"category":"建築・都市 or 自然・植物 or 食べ物 or 動物 or デザイン・アート or 人物・風景 or プロダクト or 乗り物 or その他"}`,
          },
        ],
      },
    ],
  })

  const text = message.content[0].type === 'text' ? message.content[0].text : '{}'
  let result
  try {
    const jsonMatch = text.match(/\{[\s\S]*\}/)
    result = JSON.parse(jsonMatch ? jsonMatch[0] : '{}')
  } catch {
    result = { concept: '', proportion: text, character_line: '', surface: '', edge: '', design_language: '', keywords: [], category: 'その他' }
  }

  let addressName = '位置情報なし'
  if (location) {
    addressName = await getAddressFromCoords(location.lat, location.lng)
  }

  await notion.pages.create({
    parent: { database_id: NOTION_DATABASE_ID },
    properties: {
      分析結果: {
        title: [{ text: { content: result.concept ? `${result.concept} — ${new Date().toLocaleString('ja-JP')}` : new Date().toLocaleString('ja-JP') } }],
      },
      カテゴリ: {
        select: { name: result.category || 'その他' },
      },
      場所名: {
        rich_text: [{ text: { content: addressName } }],
      },
      場所: {
        rich_text: [{ text: { content: [result.concept, result.proportion, result.character_line, result.surface, result.edge, result.design_language].filter(Boolean).join('\n\n') } }],
      },
      緯度: { number: location?.lat || 0 },
      経度: { number: location?.lng || 0 },
    },
  })

  return NextResponse.json({ ...result, address: addressName })
}