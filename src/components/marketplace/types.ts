export interface Template {
  id: string
  name: string
  description: string
  personality: string
  appearance: string
  referenceImages: string
  tags: string
  category: string
  licenseType: string
  price: number
  downloadCount: number
  rating: number
  featured: boolean
  published: boolean
  createdAt: string
  creator: { id: string; name: string; avatar: string | null }
  _count: { purchases: number; reviews: number }
}

export interface TemplateDetail extends Template {
  reviews: Array<{
    id: string
    rating: number
    comment: string
    createdAt: string
    user: { id: string; name: string; avatar: string | null }
  }>
}

