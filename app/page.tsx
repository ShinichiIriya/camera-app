'use client'

import { useState } from 'react'

export default function Home() {
  const [image, setImage] = useState<string | null>(null)
  const [location, setLocation] = useState<{lat: number, lng: number} | null>(null)
  const [result, setResult] = useState<any>(null)
  const [loading, setLoading] = useState(false)
  const [message, setMessage] = useState('')

  function compressImage(dataUrl: string): Promise<string> {
    return new Promise((resolve) => {
      const img = new Image()
      img.onload = () => {
        const canvas = document.createElement('canvas')
        const maxSize = 1024
        let width = img.width
        let height = img.height
        if (width > height && width > maxSize) {
          height = (height * maxSize) / width
          width = maxSize
        } else if (height > maxSize) {
          width = (width * maxSize) / height
          height = maxSize
        }
        canvas.width = width
        canvas.height = height
        const ctx = canvas.getContext('2d')!
        ctx.drawImage(img, 0, 0, width, height)
        resolve(canvas.toDataURL('image/jpeg', 0.8))
      }
      img.src = dataUrl
    })
  }

  async function handleImage(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return
    const reader = new FileReader()
    reader.onload = async () => {
      const compressed = await compressImage(reader.result as string)
      setImage(compressed)
      setMessage('画像を読み込みました')
    }
    reader.readAsDataURL(file)
  }

  function getLocation() {
    if (!navigator.geolocation) {
      setMessage('位置情報が使えません')
      return
    }
    setMessage('位置情報を取得中...')
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocation({ lat: pos.coords.latitude, lng: pos.coords.longitude })
        setMessage('位置情報を取得しました')
      },
      () => setMessage('位置情報の取得に失敗しました')
    )
  }

  async function analyze() {
    if (!image) return
    setLoading(true)
    setResult(null)
    setMessage('Claudeが造形を分析中...')

    const res = await fetch('/api/analyze', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ image, location }),
    })
    const data = await res.json()
    setResult(data)
    setLoading(false)
    setMessage('Notionに保存しました！')
  }

  const items = result ? [
    { label: 'プロポーション', value: result.proportion },
    { label: 'キャラクターライン', value: result.character_line },
    { label: 'サーフェス', value: result.surface },
    { label: 'エッジ処理', value: result.edge },
    { label: 'デザイン言語', value: result.design_language },
  ] : []

  return (
    <main className="min-h-screen bg-gray-50 p-6 max-w-xl mx-auto">
      <h1 className="text-2xl font-medium text-gray-800 mb-1">造形分析</h1>
      <p className="text-sm text-gray-400 mb-6">写真からAIが造形言語を読み取ります</p>

      <div className="bg-white rounded-2xl border border-gray-100 p-4 mb-3">
        <p className="text-xs font-medium text-gray-400 mb-2">写真を選ぶ</p>
        <input
          type="file"
          accept="image/*"
          capture="environment"
          onChange={handleImage}
          className="text-sm text-gray-600 w-full"
        />
        {image && (
          <img src={image} alt="撮影した画像" className="mt-3 rounded-xl w-full object-cover max-h-56" />
        )}
      </div>

      <div className="bg-white rounded-2xl border border-gray-100 p-4 mb-3">
        <p className="text-xs font-medium text-gray-400 mb-2">位置情報（任意）</p>
        <button onClick={getLocation} className="text-sm bg-gray-100 text-gray-700 rounded-lg px-4 py-2">
          現在地を取得
        </button>
        {location && (
          <p className="text-xs text-green-600 mt-2">
            緯度: {location.lat.toFixed(4)} / 経度: {location.lng.toFixed(4)}
          </p>
        )}
      </div>

      <button
        onClick={analyze}
        disabled={!image || loading}
        className="w-full text-sm bg-gray-900 text-white rounded-xl py-3 mb-3 disabled:opacity-40"
      >
        {loading ? '分析中...' : '造形を分析してNotionに保存'}
      </button>

      {message && <p className="text-xs text-blue-500 mb-4">{message}</p>}

      {result && (
        <div className="flex flex-col gap-3">

          {result.concept && (
            <div className="bg-gray-900 rounded-2xl p-5 text-center">
              <p className="text-xs font-medium text-gray-400 mb-2">コンセプトワード</p>
              <p className="text-2xl font-medium text-white">{result.concept}</p>
            </div>
          )}

          <div className="flex items-center justify-between">
            {result.address && result.address !== '位置情報なし' && (
              <p className="text-xs text-gray-400">📍 {result.address}</p>
            )}
            {result.category && (
              <span className="text-xs bg-blue-50 text-blue-600 px-3 py-1 rounded-full ml-auto">
                {result.category}
              </span>
            )}
          </div>

          {items.map((item) => item.value && (
            <div key={item.label} className="bg-white rounded-2xl border border-gray-100 p-4">
              <p className="text-xs font-medium text-gray-400 mb-1">{item.label}</p>
              <p className="text-sm text-gray-700 leading-relaxed">{item.value}</p>
            </div>
          ))}

          {result.keywords && result.keywords.length > 0 && (
            <div className="bg-white rounded-2xl border border-gray-100 p-4">
              <p className="text-xs font-medium text-gray-400 mb-2">キーワード</p>
              <div className="flex flex-wrap gap-2">
                {result.keywords.map((kw: string) => (
                  <span key={kw} className="text-xs bg-gray-100 text-gray-600 px-3 py-1 rounded-full">
                    {kw}
                  </span>
                ))}
              </div>
            </div>
          )}
                    <button
            onClick={() => {
              setImage(null)
              setResult(null)
              setLocation(null)
              setMessage('')
            }}
            className="w-full text-sm bg-gray-100 text-gray-600 rounded-xl py-3 mt-2"
          >
            もう一度撮影する
          </button>

        </div>
      )}
    </main>
  )
}