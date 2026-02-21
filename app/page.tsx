'use client'

import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react'
import { callAIAgent, AIAgentResponse } from '@/lib/aiAgent'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Switch } from '@/components/ui/switch'
import { Label } from '@/components/ui/label'
import { Separator } from '@/components/ui/separator'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Skeleton } from '@/components/ui/skeleton'
import { FaRedditAlien, FaLinkedinIn } from 'react-icons/fa'
import { BsThreads } from 'react-icons/bs'
import { RiTwitterXLine } from 'react-icons/ri'
import { HiOutlineSparkles, HiOutlineCalendar, HiOutlineClock, HiOutlineClipboardList, HiOutlinePencil, HiOutlineCheck, HiOutlineX, HiOutlineRefresh, HiOutlineChevronLeft, HiOutlineChevronRight, HiOutlineFilter, HiOutlineTrendingUp, HiOutlineDocumentText } from 'react-icons/hi'
import { IoSend } from 'react-icons/io5'

// --- Constants ---
const CONTENT_COORDINATOR_ID = '69993c1093fc697812ccadcc'
const POST_PUBLISHER_ID = '69993c2d989b4f2ac3c26b33'

// --- Types ---
interface ResearchData {
  trending_angles: string[]
  keywords: string[]
  competitor_insights: string[]
  audience_patterns: string[]
  recommended_hooks: string[]
}

interface LinkedInPost {
  content: string
  hashtags: string
  character_count: number
}

interface XPost {
  content: string
  hashtags: string
  character_count: number
}

interface RedditPost {
  title: string
  body: string
  subreddit_suggestion: string
}

interface ThreadsPost {
  content: string
  character_count: number
}

interface DraftsData {
  linkedin_post: LinkedInPost | null
  x_post: XPost | null
  reddit_post: RedditPost | null
  threads_post: ThreadsPost | null
}

interface CalendarPost {
  id: string
  platform: 'linkedin' | 'x' | 'reddit' | 'threads'
  content: string
  title?: string
  hashtags?: string
  status: 'draft' | 'scheduled' | 'published' | 'failed'
  date: string
  scheduledTime?: string
  publishedAt?: string
  errorMessage?: string
}

interface PublishingResult {
  platform: string
  status: string
  post_id: string
  error_message: string
  published_at: string
}

type ScreenKey = 'studio' | 'calendar' | 'history'

// --- Parsing Helpers ---
function parseCoordinatorResponse(result: AIAgentResponse): { drafts: DraftsData | null; research: ResearchData | null } {
  const data = result?.response?.result
  let drafts: DraftsData | null = null
  let research: ResearchData | null = null

  if (data) {
    if (data.drafts) {
      drafts = data.drafts
      research = data.research ?? null
    } else if (data.response?.drafts) {
      drafts = data.response.drafts
      research = data.response.research ?? null
    } else if (typeof data === 'string') {
      try {
        const parsed = JSON.parse(data)
        drafts = parsed.drafts ?? null
        research = parsed.research ?? null
      } catch { /* noop */ }
    } else if (data.result?.drafts) {
      drafts = data.result.drafts
      research = data.result.research ?? null
    }
  }

  if (!drafts && result?.raw_response) {
    try {
      const raw = JSON.parse(result.raw_response)
      const inner = raw.response || raw
      const innerResult = inner.result || inner
      if (innerResult.drafts) {
        drafts = innerResult.drafts
        research = innerResult.research ?? null
      }
    } catch { /* noop */ }
  }

  return { drafts, research }
}

function parsePublisherResponse(result: AIAgentResponse): PublishingResult[] {
  const data = result?.response?.result
  let publishingResults: PublishingResult[] = []

  if (data?.publishing_results && Array.isArray(data.publishing_results)) {
    publishingResults = data.publishing_results
  } else if (data?.result?.publishing_results && Array.isArray(data.result.publishing_results)) {
    publishingResults = data.result.publishing_results
  } else if (typeof data === 'string') {
    try {
      const parsed = JSON.parse(data)
      publishingResults = Array.isArray(parsed.publishing_results) ? parsed.publishing_results : []
    } catch { /* noop */ }
  }

  if (publishingResults.length === 0 && result?.raw_response) {
    try {
      const raw = JSON.parse(result.raw_response)
      const inner = raw.response?.result || raw.result || raw
      if (Array.isArray(inner.publishing_results)) {
        publishingResults = inner.publishing_results
      }
    } catch { /* noop */ }
  }

  return publishingResults
}

// --- Sample Data ---
const SAMPLE_RESEARCH: ResearchData = {
  trending_angles: [
    'Product-Led Growth is replacing Sales-Led in mid-market B2B SaaS',
    'Self-serve onboarding reduces CAC by 40-60%',
    'Community-led PLG motions gaining traction in developer tools',
    'Reverse trials outperform freemium for enterprise conversions'
  ],
  keywords: ['PLG strategy', 'product-led growth B2B', 'self-serve SaaS', 'freemium conversion', 'bottom-up adoption'],
  competitor_insights: [
    'Notion uses collaborative virality as core growth loop',
    'Figma leveraged multiplayer as key differentiator before Adobe acquisition',
    'Slack grew 30% MoM through team-invite mechanics'
  ],
  audience_patterns: [
    'B2B founders and PMs engage most with tactical how-to content',
    'LinkedIn posts with personal stories get 3x more engagement',
    'Data-driven threads outperform opinion threads on X'
  ],
  recommended_hooks: [
    'We switched from sales-led to PLG and revenue grew 3x. Here is the playbook.',
    'The #1 mistake B2B SaaS founders make with freemium pricing',
    'Why your sales team might be your biggest growth bottleneck'
  ]
}

const SAMPLE_DRAFTS: DraftsData = {
  linkedin_post: {
    content: "We switched from a sales-led motion to product-led growth 18 months ago.\n\nThe result? 3x revenue growth and 60% lower CAC.\n\nHere's the exact playbook we followed:\n\n1. We removed all gates from our core product\n2. Built a self-serve onboarding flow (took 6 weeks)\n3. Added collaborative features that drove organic invites\n4. Created usage-based triggers for upsell conversations\n5. Let the product qualify leads instead of SDRs\n\nThe hardest part? Convincing our sales team this wasn't about replacing them -- it was about giving them warmer, more qualified leads.\n\nKey metrics after the switch:\n- Trial-to-paid conversion: 12% to 24%\n- Time to first value: 7 days to 45 minutes\n- NPS score: 32 to 67\n\nPLG isn't just a growth strategy. It's a fundamental shift in how you think about your customer's journey.\n\nThe product IS the marketing. The experience IS the sales pitch.\n\nWhat's your experience with PLG? Drop your thoughts below.",
    hashtags: '#ProductLedGrowth #SaaS #B2B #StartupGrowth #PLG',
    character_count: 892
  },
  x_post: {
    content: "We went from sales-led to PLG and grew revenue 3x in 18 months.\n\nThe playbook:\n- Remove product gates\n- Self-serve onboarding\n- Collaborative virality\n- Usage-based upsells\n\nResult: 2x conversion, 60% lower CAC.\n\nPLG isn't a tactic. It's a mindset shift.",
    hashtags: '#PLG #SaaS #B2B',
    character_count: 267
  },
  reddit_post: {
    title: "How we 3x'd revenue by switching from sales-led to product-led growth (detailed breakdown)",
    body: "Hey r/SaaS,\n\nI've been seeing a lot of debate about PLG vs sales-led motions, so I wanted to share our actual experience making the switch.\n\n**Background:** We're a B2B SaaS tool in the project management space, ~$5M ARR when we started the transition.\n\n**What we did:**\n\n1. Removed all gates from our core product (scary, but necessary)\n2. Built self-serve onboarding (6-week project)\n3. Added team invite mechanics for organic growth\n4. Created usage-based triggers for sales conversations\n\n**Results after 18 months:**\n- Revenue: $5M -> $15M ARR\n- CAC dropped by 60%\n- Trial-to-paid: 12% -> 24%\n- Time to first value: 7 days -> 45 minutes\n\n**What surprised us:**\n- Our sales team actually closed MORE deals with warmer leads\n- Support tickets decreased because onboarding was better\n- Enterprise customers started self-qualifying\n\n**Biggest mistake:** We tried to do it all at once. Should have phased it over 3-4 months.\n\nHappy to answer questions about the specifics. AMA!",
    subreddit_suggestion: 'r/SaaS'
  },
  threads_post: {
    content: "Everyone's talking about product-led growth but here's what nobody tells you:\n\nIt's not about removing your sales team.\n\nIt's about making your product so good that it sells itself.\n\nWe made the switch 18 months ago. Revenue went 3x. CAC dropped 60%.\n\nThe secret? Let users experience value BEFORE asking them to pay.\n\nSimple concept. Hard execution.",
    character_count: 378
  }
}

function buildSampleCalendarPosts(): CalendarPost[] {
  const today = new Date()
  const fmt = (d: Date) => d.toISOString().split('T')[0]
  const offset = (days: number) => {
    const d = new Date(today)
    d.setDate(d.getDate() + days)
    return d
  }
  return [
    {
      id: 'sample-1', platform: 'linkedin',
      content: 'We switched from a sales-led motion to product-led growth...',
      hashtags: '#ProductLedGrowth #SaaS', status: 'published',
      date: fmt(today), publishedAt: today.toISOString()
    },
    {
      id: 'sample-2', platform: 'x',
      content: 'We went from sales-led to PLG and grew revenue 3x...',
      hashtags: '#PLG #SaaS', status: 'published',
      date: fmt(today), publishedAt: today.toISOString()
    },
    {
      id: 'sample-3', platform: 'reddit',
      content: "How we 3x'd revenue by switching from sales-led to product-led growth",
      title: "How we 3x'd revenue by switching to PLG",
      status: 'scheduled', date: fmt(offset(2)), scheduledTime: '14:00'
    },
    {
      id: 'sample-4', platform: 'threads',
      content: "Everyone's talking about product-led growth but here's what nobody tells you...",
      status: 'draft', date: fmt(offset(4))
    },
    {
      id: 'sample-5', platform: 'linkedin',
      content: 'The future of B2B marketing is community-led. Here is why...',
      hashtags: '#B2B #CommunityLed', status: 'failed',
      date: fmt(offset(-3)), errorMessage: 'Rate limit exceeded'
    }
  ]
}

// --- Utility Functions ---
function generateId(): string {
  return Math.random().toString(36).substring(2, 15) + Math.random().toString(36).substring(2, 15)
}

function platformColor(platform: string): string {
  switch (platform.toLowerCase()) {
    case 'linkedin': return '#0A66C2'
    case 'x': case 'twitter': return '#141414'
    case 'reddit': return '#FF4500'
    case 'threads': return '#555555'
    default: return '#666666'
  }
}

function platformLabel(platform: string): string {
  switch (platform.toLowerCase()) {
    case 'linkedin': return 'LinkedIn'
    case 'x': case 'twitter': return 'X (Twitter)'
    case 'reddit': return 'Reddit'
    case 'threads': return 'Threads'
    default: return platform
  }
}

function statusBadgeClasses(status: string): string {
  switch (status) {
    case 'published': return 'bg-green-100 text-green-800 border-green-300'
    case 'scheduled': return 'bg-blue-100 text-blue-800 border-blue-300'
    case 'draft': return 'bg-yellow-100 text-yellow-800 border-yellow-300'
    case 'failed': return 'bg-red-100 text-red-800 border-red-300'
    default: return 'bg-muted text-muted-foreground'
  }
}

function charLimit(platform: string): number {
  switch (platform) {
    case 'linkedin': return 3000
    case 'x': return 280
    case 'reddit': return 40000
    case 'threads': return 500
    default: return 5000
  }
}

const LOADING_MESSAGES = [
  'Researching trending angles...',
  'Analyzing competitor content...',
  'Writing platform-specific drafts...',
  'Finalizing content...'
]

// --- Inline Components ---
function PlatformIcon({ platform, size = 16 }: { platform: string; size?: number }) {
  const p = platform.toLowerCase()
  if (p === 'linkedin') return <FaLinkedinIn size={size} />
  if (p === 'x' || p === 'twitter') return <RiTwitterXLine size={size} />
  if (p === 'reddit') return <FaRedditAlien size={size} />
  if (p === 'threads') return <BsThreads size={size} />
  return <HiOutlineDocumentText size={size} />
}

function InlineStatus({ type, message, onDismiss }: { type: 'success' | 'error' | 'info'; message: string; onDismiss?: () => void }) {
  const colorMap = {
    success: 'border-green-400 bg-green-50 text-green-800',
    error: 'border-red-400 bg-red-50 text-red-800',
    info: 'border-blue-400 bg-blue-50 text-blue-800'
  }
  return (
    <div className={`flex items-center justify-between px-4 py-3 border ${colorMap[type]} text-sm`}>
      <div className="flex items-center gap-2">
        {type === 'success' && <HiOutlineCheck size={16} />}
        {type === 'error' && <HiOutlineX size={16} />}
        <span>{message}</span>
      </div>
      {onDismiss && (
        <button onClick={onDismiss} className="ml-4 opacity-60 hover:opacity-100 transition-opacity">
          <HiOutlineX size={14} />
        </button>
      )}
    </div>
  )
}

function ResearchSection({ research }: { research: ResearchData | null }) {
  const [expanded, setExpanded] = useState(false)
  if (!research) return null

  return (
    <div className="border border-border bg-card">
      <button onClick={() => setExpanded(!expanded)} className="w-full flex items-center justify-between px-5 py-3 text-left hover:bg-muted/50 transition-colors">
        <div className="flex items-center gap-2">
          <HiOutlineTrendingUp size={18} />
          <span className="font-serif font-bold tracking-tight text-sm">Research Insights</span>
        </div>
        <span className="text-xs text-muted-foreground">{expanded ? 'Collapse' : 'Expand'}</span>
      </button>
      {expanded && (
        <div className="px-5 pb-5 space-y-4">
          <Separator />
          {Array.isArray(research?.trending_angles) && research.trending_angles.length > 0 && (
            <div>
              <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider mb-2">Trending Angles</p>
              <div className="flex flex-wrap gap-2">
                {research.trending_angles.map((a, i) => (
                  <Badge key={i} variant="secondary" className="text-xs font-normal border border-border">{a}</Badge>
                ))}
              </div>
            </div>
          )}
          {Array.isArray(research?.keywords) && research.keywords.length > 0 && (
            <div>
              <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider mb-2">Keywords</p>
              <div className="flex flex-wrap gap-2">
                {research.keywords.map((k, i) => (
                  <Badge key={i} variant="outline" className="text-xs font-normal">{k}</Badge>
                ))}
              </div>
            </div>
          )}
          {Array.isArray(research?.competitor_insights) && research.competitor_insights.length > 0 && (
            <div>
              <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider mb-2">Competitor Insights</p>
              <ul className="space-y-1">
                {research.competitor_insights.map((c, i) => (
                  <li key={i} className="text-sm text-foreground leading-relaxed pl-3 border-l-2 border-muted">{c}</li>
                ))}
              </ul>
            </div>
          )}
          {Array.isArray(research?.audience_patterns) && research.audience_patterns.length > 0 && (
            <div>
              <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider mb-2">Audience Patterns</p>
              <ul className="space-y-1">
                {research.audience_patterns.map((p, i) => (
                  <li key={i} className="text-sm text-foreground leading-relaxed pl-3 border-l-2 border-muted">{p}</li>
                ))}
              </ul>
            </div>
          )}
          {Array.isArray(research?.recommended_hooks) && research.recommended_hooks.length > 0 && (
            <div>
              <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider mb-2">Recommended Hooks</p>
              <div className="space-y-2">
                {research.recommended_hooks.map((h, i) => (
                  <div key={i} className="text-sm italic text-foreground bg-muted/50 px-3 py-2 border-l-2 border-foreground">&ldquo;{h}&rdquo;</div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  )
}

function DraftCard({
  platform, content, hashtags, characterCount, title, subredditSuggestion,
  enabled, onToggle, onContentChange, onTitleChange,
  scheduledTime, onScheduledTimeChange, publishStatus
}: {
  platform: string; content: string; hashtags?: string; characterCount?: number
  title?: string; subredditSuggestion?: string
  enabled: boolean; onToggle: () => void
  onContentChange: (val: string) => void; onTitleChange?: (val: string) => void
  scheduledTime?: string; onScheduledTimeChange: (val: string) => void
  publishStatus?: { status: string; message?: string }
}) {
  const limit = charLimit(platform)
  const count = content?.length ?? 0

  return (
    <div className={`border bg-card transition-opacity ${enabled ? 'border-border opacity-100' : 'border-muted opacity-50'}`}>
      <div className="flex items-center justify-between px-4 py-3 border-b border-border">
        <div className="flex items-center gap-2">
          <span style={{ color: platformColor(platform) }}>
            <PlatformIcon platform={platform} size={18} />
          </span>
          <span className="font-serif font-bold tracking-tight text-sm">{platformLabel(platform)}</span>
        </div>
        <div className="flex items-center gap-3">
          {publishStatus && (
            <Badge className={`text-xs ${publishStatus.status === 'success' ? 'bg-green-100 text-green-800' : publishStatus.status === 'failed' ? 'bg-red-100 text-red-800' : 'bg-blue-100 text-blue-800'}`}>
              {publishStatus.status === 'success' ? 'Published' : publishStatus.status === 'failed' ? 'Failed' : publishStatus.status}
            </Badge>
          )}
          <Switch checked={enabled} onCheckedChange={onToggle} />
        </div>
      </div>
      <div className="p-4 space-y-3">
        {platform === 'reddit' && (
          <div>
            <Label className="text-xs text-muted-foreground uppercase tracking-wider">Title</Label>
            <Input value={title ?? ''} onChange={(e) => onTitleChange?.(e.target.value)} className="mt-1 text-sm border-border" disabled={!enabled} />
          </div>
        )}
        <div>
          {platform === 'reddit' && <Label className="text-xs text-muted-foreground uppercase tracking-wider">Body</Label>}
          <Textarea
            value={content}
            onChange={(e) => onContentChange(e.target.value)}
            className="mt-1 text-sm border-border min-h-[140px] leading-relaxed resize-y"
            disabled={!enabled}
          />
        </div>
        <div className="flex items-center justify-between text-xs text-muted-foreground">
          <div className="flex items-center gap-3">
            <span className={count > limit ? 'text-red-600 font-medium' : ''}>{count} / {limit} chars</span>
            {hashtags && <span className="truncate max-w-[200px]">{hashtags}</span>}
            {subredditSuggestion && <Badge variant="outline" className="text-xs">{subredditSuggestion}</Badge>}
          </div>
        </div>
        <div className="flex items-center gap-2">
          <HiOutlineClock size={14} className="text-muted-foreground flex-shrink-0" />
          <Input
            type="datetime-local"
            value={scheduledTime ?? ''}
            onChange={(e) => onScheduledTimeChange(e.target.value)}
            className="text-xs border-border h-8 w-auto"
            disabled={!enabled}
          />
          <span className="text-xs text-muted-foreground whitespace-nowrap">Schedule (optional)</span>
        </div>
        {publishStatus?.status === 'failed' && publishStatus?.message && (
          <div className="text-xs text-red-600 bg-red-50 px-3 py-2 border border-red-200">{publishStatus.message}</div>
        )}
      </div>
    </div>
  )
}

function CalendarGrid({ posts, onPostClick, platformFilters, statusFilter }: {
  posts: CalendarPost[]
  onPostClick: (post: CalendarPost) => void
  platformFilters: Record<string, boolean>
  statusFilter: string
}) {
  const [currentDate, setCurrentDate] = useState(() => new Date())
  const year = currentDate.getFullYear()
  const month = currentDate.getMonth()
  const monthName = currentDate.toLocaleString('default', { month: 'long' })
  const firstDay = new Date(year, month, 1).getDay()
  const daysInMonth = new Date(year, month + 1, 0).getDate()
  const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

  const filteredPosts = useMemo(() => {
    return posts.filter(p => {
      if (!platformFilters[p.platform]) return false
      if (statusFilter !== 'all' && p.status !== statusFilter) return false
      return true
    })
  }, [posts, platformFilters, statusFilter])

  const postsForDay = useCallback((day: number) => {
    const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`
    return filteredPosts.filter(p => p.date === dateStr)
  }, [filteredPosts, year, month])

  const prevMonth = () => setCurrentDate(new Date(year, month - 1, 1))
  const nextMonth = () => setCurrentDate(new Date(year, month + 1, 1))

  const cells: React.ReactNode[] = []
  for (let i = 0; i < firstDay; i++) {
    cells.push(<div key={`empty-${i}`} className="min-h-[100px] bg-muted/20 border border-border" />)
  }

  const todayStr = new Date().toISOString().split('T')[0]

  for (let day = 1; day <= daysInMonth; day++) {
    const dayPosts = postsForDay(day)
    const cellDateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`
    const isToday = cellDateStr === todayStr
    cells.push(
      <div key={day} className={`min-h-[100px] border border-border p-1.5 ${isToday ? 'bg-muted/40' : 'bg-card'}`}>
        <div className={`text-xs mb-1 px-0.5 ${isToday ? 'text-foreground font-bold' : 'text-muted-foreground font-medium'}`}>{day}</div>
        <div className="space-y-0.5">
          {dayPosts.slice(0, 3).map(post => (
            <button
              key={post.id}
              onClick={() => onPostClick(post)}
              className="w-full flex items-center gap-1 px-1 py-0.5 text-left hover:bg-muted/80 transition-colors"
              style={{ borderLeftColor: platformColor(post.platform), borderLeftWidth: 3, borderLeftStyle: 'solid' }}
            >
              <span style={{ color: platformColor(post.platform) }} className="flex-shrink-0">
                <PlatformIcon platform={post.platform} size={10} />
              </span>
              <span className="text-[10px] truncate flex-1">{post.content?.substring(0, 20)}</span>
              <span className={`w-1.5 h-1.5 flex-shrink-0 ${post.status === 'published' ? 'bg-green-500' : post.status === 'scheduled' ? 'bg-blue-500' : post.status === 'failed' ? 'bg-red-500' : 'bg-yellow-500'}`} />
            </button>
          ))}
          {dayPosts.length > 3 && (
            <span className="text-[9px] text-muted-foreground px-1">+{dayPosts.length - 3} more</span>
          )}
        </div>
      </div>
    )
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-4">
        <h2 className="font-serif font-bold tracking-tight text-lg">{monthName} {year}</h2>
        <div className="flex items-center gap-1">
          <Button variant="outline" size="sm" onClick={prevMonth} className="h-8 w-8 p-0">
            <HiOutlineChevronLeft size={16} />
          </Button>
          <Button variant="outline" size="sm" onClick={nextMonth} className="h-8 w-8 p-0">
            <HiOutlineChevronRight size={16} />
          </Button>
        </div>
      </div>
      <div className="grid grid-cols-7">
        {dayNames.map(d => (
          <div key={d} className="text-center text-xs font-medium text-muted-foreground py-2 border border-border bg-muted/30">{d}</div>
        ))}
      </div>
      <div className="grid grid-cols-7">
        {cells}
      </div>
    </div>
  )
}

function PostDetailPanel({ post, onClose }: { post: CalendarPost | null; onClose: () => void }) {
  if (!post) return null
  return (
    <div className="fixed inset-y-0 right-0 w-96 bg-card border-l border-border z-50 flex flex-col">
      <div className="flex items-center justify-between px-5 py-4 border-b border-border">
        <div className="flex items-center gap-2">
          <span style={{ color: platformColor(post.platform) }}>
            <PlatformIcon platform={post.platform} size={18} />
          </span>
          <span className="font-serif font-bold tracking-tight">{platformLabel(post.platform)}</span>
        </div>
        <button onClick={onClose} className="text-muted-foreground hover:text-foreground transition-colors">
          <HiOutlineX size={20} />
        </button>
      </div>
      <ScrollArea className="flex-1">
        <div className="p-5 space-y-4">
          <div>
            <Badge className={`text-xs ${statusBadgeClasses(post.status)}`}>{post.status}</Badge>
          </div>
          {post.title && (
            <div>
              <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider mb-1">Title</p>
              <p className="text-sm font-medium leading-relaxed">{post.title}</p>
            </div>
          )}
          <div>
            <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider mb-1">Content</p>
            <p className="text-sm leading-relaxed whitespace-pre-wrap">{post.content}</p>
          </div>
          {post.hashtags && (
            <div>
              <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider mb-1">Hashtags</p>
              <p className="text-sm text-muted-foreground">{post.hashtags}</p>
            </div>
          )}
          {post.scheduledTime && (
            <div>
              <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider mb-1">Scheduled Time</p>
              <p className="text-sm">{post.scheduledTime}</p>
            </div>
          )}
          {post.publishedAt && (
            <div>
              <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider mb-1">Published At</p>
              <p className="text-sm">{new Date(post.publishedAt).toLocaleString()}</p>
            </div>
          )}
          {post.errorMessage && (
            <div>
              <p className="text-xs font-medium text-red-600 uppercase tracking-wider mb-1">Error</p>
              <p className="text-sm text-red-600">{post.errorMessage}</p>
            </div>
          )}
          <div>
            <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider mb-1">Date</p>
            <p className="text-sm">{post.date}</p>
          </div>
        </div>
      </ScrollArea>
    </div>
  )
}

// --- Error Boundary ---
class PageErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; error: string }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props)
    this.state = { hasError: false, error: '' }
  }
  static getDerivedStateFromError(error: Error) {
    return { hasError: true, error: error.message }
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-background text-foreground">
          <div className="text-center p-8 max-w-md">
            <h2 className="text-xl font-semibold mb-2">Something went wrong</h2>
            <p className="text-muted-foreground mb-4 text-sm">{this.state.error}</p>
            <button onClick={() => this.setState({ hasError: false, error: '' })} className="px-4 py-2 bg-primary text-primary-foreground text-sm">Try again</button>
          </div>
        </div>
      )
    }
    return this.props.children
  }
}

// --- Main Page ---
export default function Page() {
  // Navigation
  const [activeScreen, setActiveScreen] = useState<ScreenKey>('studio')

  // Sample data toggle
  const [showSample, setShowSample] = useState(false)
  const [samplePosts] = useState<CalendarPost[]>(() => buildSampleCalendarPosts())

  // Studio state
  const [topic, setTopic] = useState('')
  const [brandVoice, setBrandVoice] = useState('')
  const [showBrandVoice, setShowBrandVoice] = useState(false)
  const [generating, setGenerating] = useState(false)
  const [loadingMsgIndex, setLoadingMsgIndex] = useState(0)
  const [research, setResearch] = useState<ResearchData | null>(null)
  const [drafts, setDrafts] = useState<DraftsData | null>(null)
  const [draftEdits, setDraftEdits] = useState<Record<string, string>>({})
  const [platformToggles, setPlatformToggles] = useState<Record<string, boolean>>({ linkedin: true, x: true, reddit: true, threads: true })
  const [scheduledTimes, setScheduledTimes] = useState<Record<string, string>>({})
  const [publishing, setPublishing] = useState(false)
  const [publishStatuses, setPublishStatuses] = useState<Record<string, { status: string; message?: string }>>({})
  const [studioMessage, setStudioMessage] = useState<{ type: 'success' | 'error' | 'info'; text: string } | null>(null)
  const [activeAgentId, setActiveAgentId] = useState<string | null>(null)

  // Calendar / History State
  const [calendarPosts, setCalendarPosts] = useState<CalendarPost[]>([])
  const [selectedPost, setSelectedPost] = useState<CalendarPost | null>(null)
  const [calendarPlatformFilters, setCalendarPlatformFilters] = useState<Record<string, boolean>>({ linkedin: true, x: true, reddit: true, threads: true })
  const [calendarStatusFilter, setCalendarStatusFilter] = useState('all')

  // History filters
  const [historyPlatformFilter, setHistoryPlatformFilter] = useState<Record<string, boolean>>({ linkedin: true, x: true, reddit: true, threads: true })
  const [historyStatusFilter, setHistoryStatusFilter] = useState('all')
  const [historyDateFrom, setHistoryDateFrom] = useState('')
  const [historyDateTo, setHistoryDateTo] = useState('')
  const [expandedHistoryId, setExpandedHistoryId] = useState<string | null>(null)

  // Loading messages cycling
  useEffect(() => {
    if (!generating) return
    const interval = setInterval(() => {
      setLoadingMsgIndex(prev => (prev + 1) % LOADING_MESSAGES.length)
    }, 3000)
    return () => clearInterval(interval)
  }, [generating])

  // Auto-dismiss studio message
  useEffect(() => {
    if (studioMessage?.type === 'success') {
      const timer = setTimeout(() => setStudioMessage(null), 5000)
      return () => clearTimeout(timer)
    }
  }, [studioMessage])

  // Derived display data
  const displayResearch = showSample && !research ? SAMPLE_RESEARCH : research
  const displayDrafts = showSample && !drafts ? SAMPLE_DRAFTS : drafts
  const displayCalendarPosts = showSample && calendarPosts.length === 0 ? samplePosts : calendarPosts

  // Content helpers
  function getContent(platform: string, field: string, fallback: string): string {
    const key = `${platform}_${field}`
    return draftEdits[key] ?? fallback
  }

  function setContent(platform: string, field: string, value: string) {
    setDraftEdits(prev => ({ ...prev, [`${platform}_${field}`]: value }))
  }

  // Generate drafts
  const handleGenerate = async () => {
    if (!topic.trim()) return
    setGenerating(true)
    setLoadingMsgIndex(0)
    setResearch(null)
    setDrafts(null)
    setDraftEdits({})
    setPublishStatuses({})
    setStudioMessage(null)
    setActiveAgentId(CONTENT_COORDINATOR_ID)

    try {
      const message = `Topic: ${topic}${brandVoice.trim() ? `\n\nBrand Voice Notes: ${brandVoice}` : ''}\n\nPlease research this topic and generate platform-specific post drafts for LinkedIn, X (Twitter), Reddit, and Threads.`
      const result = await callAIAgent(message, CONTENT_COORDINATOR_ID)

      if (result.success) {
        const parsed = parseCoordinatorResponse(result)
        setResearch(parsed.research)
        setDrafts(parsed.drafts)
        if (parsed.drafts) {
          setStudioMessage({ type: 'success', text: 'Drafts generated successfully. Review and edit below.' })
        } else {
          setStudioMessage({ type: 'error', text: 'Agent responded but no drafts were found in the response. Please try again.' })
        }
      } else {
        setStudioMessage({ type: 'error', text: result.error ?? 'Failed to generate drafts. Please try again.' })
      }
    } catch {
      setStudioMessage({ type: 'error', text: 'An unexpected error occurred. Please try again.' })
    } finally {
      setGenerating(false)
      setActiveAgentId(null)
    }
  }

  // Publish
  const handlePublish = async () => {
    const activeDrafts = displayDrafts
    if (!activeDrafts) return

    setPublishing(true)
    setPublishStatuses({})
    setStudioMessage(null)
    setActiveAgentId(POST_PUBLISHER_ID)

    const selectedPosts: Array<{ platform: string; content: string; title?: string; hashtags?: string; platformKey: string }> = []

    if (platformToggles.linkedin && activeDrafts.linkedin_post) {
      selectedPosts.push({
        platform: 'LinkedIn',
        content: getContent('linkedin', 'content', activeDrafts.linkedin_post.content ?? ''),
        hashtags: activeDrafts.linkedin_post.hashtags ?? '',
        platformKey: 'linkedin'
      })
    }
    if (platformToggles.x && activeDrafts.x_post) {
      selectedPosts.push({
        platform: 'X (Twitter)',
        content: getContent('x', 'content', activeDrafts.x_post.content ?? ''),
        hashtags: activeDrafts.x_post.hashtags ?? '',
        platformKey: 'x'
      })
    }
    if (platformToggles.reddit && activeDrafts.reddit_post) {
      selectedPosts.push({
        platform: 'Reddit',
        content: getContent('reddit', 'body', activeDrafts.reddit_post.body ?? ''),
        title: getContent('reddit', 'title', activeDrafts.reddit_post.title ?? ''),
        platformKey: 'reddit'
      })
    }
    if (platformToggles.threads && activeDrafts.threads_post) {
      selectedPosts.push({
        platform: 'Threads',
        content: getContent('threads', 'content', activeDrafts.threads_post.content ?? ''),
        platformKey: 'threads'
      })
    }

    if (selectedPosts.length === 0) {
      setStudioMessage({ type: 'error', text: 'No platforms selected. Toggle at least one platform.' })
      setPublishing(false)
      setActiveAgentId(null)
      return
    }

    const publishMessage = `Publish the following approved posts to their respective platforms:\n\n${selectedPosts.map(post => `Platform: ${post.platform}\nContent: ${post.content}${post.title ? `\nTitle: ${post.title}` : ''}${post.hashtags ? `\nHashtags: ${post.hashtags}` : ''}`).join('\n\n---\n\n')}\n\nPlease publish each post to its designated platform and return the status for each.`

    try {
      const result = await callAIAgent(publishMessage, POST_PUBLISHER_ID)

      if (result.success) {
        const publishResults = parsePublisherResponse(result)
        const newStatuses: Record<string, { status: string; message?: string }> = {}
        const newCalendarPosts: CalendarPost[] = []
        const today = new Date().toISOString().split('T')[0]

        if (Array.isArray(publishResults) && publishResults.length > 0) {
          publishResults.forEach((pr) => {
            const pRaw = (pr.platform ?? '').toLowerCase().replace('x (twitter)', 'x').replace('twitter', 'x')
            const pName = (['linkedin', 'x', 'reddit', 'threads'].includes(pRaw)) ? pRaw : 'linkedin'
            newStatuses[pName] = { status: pr.status ?? 'unknown', message: pr.error_message || undefined }

            const matchedSelected = selectedPosts.find(sp => sp.platformKey === pName)
            newCalendarPosts.push({
              id: generateId(),
              platform: pName as CalendarPost['platform'],
              content: matchedSelected?.content ?? '',
              title: matchedSelected?.title,
              hashtags: matchedSelected?.hashtags,
              status: pr.status === 'success' ? 'published' : pr.status === 'scheduled' ? 'scheduled' : 'failed',
              date: today,
              publishedAt: pr.published_at || new Date().toISOString(),
              errorMessage: pr.error_message || undefined
            })
          })
        } else {
          selectedPosts.forEach(sp => {
            newStatuses[sp.platformKey] = { status: 'success' }
            newCalendarPosts.push({
              id: generateId(),
              platform: sp.platformKey as CalendarPost['platform'],
              content: sp.content,
              title: sp.title,
              hashtags: sp.hashtags,
              status: 'published',
              date: today,
              publishedAt: new Date().toISOString()
            })
          })
        }

        setPublishStatuses(newStatuses)
        setCalendarPosts(prev => [...prev, ...newCalendarPosts])
        setStudioMessage({ type: 'success', text: 'Posts published successfully!' })
      } else {
        setStudioMessage({ type: 'error', text: result.error ?? 'Publishing failed. Please try again.' })
      }
    } catch {
      setStudioMessage({ type: 'error', text: 'An unexpected error occurred while publishing.' })
    } finally {
      setPublishing(false)
      setActiveAgentId(null)
    }
  }

  // Save as drafts
  const handleSaveDrafts = () => {
    const activeDrafts = displayDrafts
    if (!activeDrafts) return

    const today = new Date().toISOString().split('T')[0]
    const newPosts: CalendarPost[] = []

    if (platformToggles.linkedin && activeDrafts.linkedin_post) {
      const st = scheduledTimes.linkedin
      newPosts.push({
        id: generateId(), platform: 'linkedin',
        content: getContent('linkedin', 'content', activeDrafts.linkedin_post.content ?? ''),
        hashtags: activeDrafts.linkedin_post.hashtags ?? '',
        status: st ? 'scheduled' : 'draft',
        date: st ? st.split('T')[0] : today,
        scheduledTime: st || undefined
      })
    }
    if (platformToggles.x && activeDrafts.x_post) {
      const st = scheduledTimes.x
      newPosts.push({
        id: generateId(), platform: 'x',
        content: getContent('x', 'content', activeDrafts.x_post.content ?? ''),
        hashtags: activeDrafts.x_post.hashtags ?? '',
        status: st ? 'scheduled' : 'draft',
        date: st ? st.split('T')[0] : today,
        scheduledTime: st || undefined
      })
    }
    if (platformToggles.reddit && activeDrafts.reddit_post) {
      const st = scheduledTimes.reddit
      newPosts.push({
        id: generateId(), platform: 'reddit',
        content: getContent('reddit', 'body', activeDrafts.reddit_post.body ?? ''),
        title: getContent('reddit', 'title', activeDrafts.reddit_post.title ?? ''),
        status: st ? 'scheduled' : 'draft',
        date: st ? st.split('T')[0] : today,
        scheduledTime: st || undefined
      })
    }
    if (platformToggles.threads && activeDrafts.threads_post) {
      const st = scheduledTimes.threads
      newPosts.push({
        id: generateId(), platform: 'threads',
        content: getContent('threads', 'content', activeDrafts.threads_post.content ?? ''),
        status: st ? 'scheduled' : 'draft',
        date: st ? st.split('T')[0] : today,
        scheduledTime: st || undefined
      })
    }

    setCalendarPosts(prev => [...prev, ...newPosts])
    setStudioMessage({ type: 'success', text: `${newPosts.length} draft(s) saved to calendar.` })
  }

  // Filtered history
  const historyPosts = useMemo(() => {
    return displayCalendarPosts
      .filter(p => {
        if (!historyPlatformFilter[p.platform]) return false
        if (historyStatusFilter !== 'all' && p.status !== historyStatusFilter) return false
        if (historyDateFrom && p.date < historyDateFrom) return false
        if (historyDateTo && p.date > historyDateTo) return false
        return true
      })
      .sort((a, b) => b.date.localeCompare(a.date))
  }, [displayCalendarPosts, historyPlatformFilter, historyStatusFilter, historyDateFrom, historyDateTo])

  // Nav items
  const navItems: Array<{ key: ScreenKey; label: string; icon: React.ReactNode }> = [
    { key: 'studio', label: 'Content Studio', icon: <HiOutlinePencil size={18} /> },
    { key: 'calendar', label: 'Content Calendar', icon: <HiOutlineCalendar size={18} /> },
    { key: 'history', label: 'Post History', icon: <HiOutlineClipboardList size={18} /> }
  ]

  return (
    <PageErrorBoundary>
      <div className="min-h-screen bg-background text-foreground flex font-sans">
        {/* Sidebar */}
        <aside className="w-64 min-h-screen bg-card border-r border-border flex flex-col fixed left-0 top-0 bottom-0 z-40">
          <div className="px-6 py-6 border-b border-border">
            <h1 className="font-serif font-bold text-xl tracking-tight">ContentForge</h1>
            <p className="text-xs text-muted-foreground mt-1 leading-relaxed">AI Content Team for Multi-Platform Publishing</p>
          </div>
          <nav className="flex-1 px-3 py-4 space-y-1">
            {navItems.map(item => (
              <button
                key={item.key}
                onClick={() => setActiveScreen(item.key)}
                className={`w-full flex items-center gap-3 px-3 py-2.5 text-sm text-left transition-colors ${activeScreen === item.key ? 'bg-primary text-primary-foreground font-medium' : 'text-foreground hover:bg-muted'}`}
              >
                {item.icon}
                {item.label}
              </button>
            ))}
          </nav>
          <div className="px-4 py-4 border-t border-border space-y-3">
            <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Agents</p>
            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <div className={`w-2 h-2 flex-shrink-0 ${activeAgentId === CONTENT_COORDINATOR_ID ? 'bg-green-500 animate-pulse' : 'bg-muted-foreground/30'}`} />
                <span className="text-xs text-foreground">Content Coordinator</span>
              </div>
              <div className="flex items-center gap-2">
                <div className={`w-2 h-2 flex-shrink-0 ${activeAgentId === POST_PUBLISHER_ID ? 'bg-green-500 animate-pulse' : 'bg-muted-foreground/30'}`} />
                <span className="text-xs text-foreground">Post Publisher</span>
              </div>
            </div>
            <p className="text-[10px] text-muted-foreground leading-relaxed">The Coordinator manages Research and Writing sub-agents internally.</p>
          </div>
        </aside>

        {/* Main */}
        <main className="flex-1 ml-64 min-h-screen">
          <header className="sticky top-0 z-30 bg-card border-b border-border px-8 py-4 flex items-center justify-between">
            <h2 className="font-serif font-bold text-lg tracking-tight">{navItems.find(n => n.key === activeScreen)?.label ?? ''}</h2>
            <div className="flex items-center gap-3">
              <Label htmlFor="sample-toggle" className="text-xs text-muted-foreground cursor-pointer">Sample Data</Label>
              <Switch id="sample-toggle" checked={showSample} onCheckedChange={setShowSample} />
            </div>
          </header>

          <div className="p-8">
            {/* ============ CONTENT STUDIO ============ */}
            {activeScreen === 'studio' && (
              <div className="max-w-5xl mx-auto space-y-6">
                {/* Topic Input */}
                <div className="border border-border bg-card p-6 space-y-4">
                  <div className="space-y-2">
                    <Label className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Topic or Keyword</Label>
                    <Input
                      value={topic}
                      onChange={(e) => setTopic(e.target.value)}
                      placeholder="Enter topic or keyword, e.g., PLG strategies for B2B SaaS..."
                      className="text-sm border-border h-11"
                      onKeyDown={(e) => { if (e.key === 'Enter' && !generating && topic.trim()) handleGenerate() }}
                    />
                  </div>
                  <div>
                    <button
                      onClick={() => setShowBrandVoice(!showBrandVoice)}
                      className="text-xs text-muted-foreground hover:text-foreground flex items-center gap-1 transition-colors"
                    >
                      <HiOutlineFilter size={12} />
                      {showBrandVoice ? 'Hide' : 'Add'} brand voice notes
                    </button>
                    {showBrandVoice && (
                      <Textarea
                        value={brandVoice}
                        onChange={(e) => setBrandVoice(e.target.value)}
                        placeholder="Describe your brand's tone, style, audience... (optional)"
                        className="mt-2 text-sm border-border min-h-[80px]"
                      />
                    )}
                  </div>
                  <Button onClick={handleGenerate} disabled={generating || !topic.trim()} className="h-10 px-6">
                    {generating ? (
                      <span className="flex items-center gap-2">
                        <HiOutlineRefresh size={16} className="animate-spin" />
                        Generating...
                      </span>
                    ) : (
                      <span className="flex items-center gap-2">
                        <HiOutlineSparkles size={16} />
                        Generate Drafts
                      </span>
                    )}
                  </Button>
                </div>

                {/* Loading Skeleton */}
                {generating && (
                  <div className="space-y-4">
                    <div className="border border-border bg-card p-5">
                      <div className="flex items-center gap-2 text-sm text-muted-foreground">
                        <HiOutlineRefresh size={14} className="animate-spin" />
                        <span>{LOADING_MESSAGES[loadingMsgIndex]}</span>
                      </div>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {[1, 2, 3, 4].map(i => (
                        <div key={i} className="border border-border bg-card p-4 space-y-3">
                          <div className="flex items-center gap-2">
                            <Skeleton className="w-5 h-5" />
                            <Skeleton className="w-24 h-4" />
                          </div>
                          <Skeleton className="w-full h-32" />
                          <Skeleton className="w-1/3 h-3" />
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Status Message */}
                {studioMessage && (
                  <InlineStatus type={studioMessage.type} message={studioMessage.text} onDismiss={() => setStudioMessage(null)} />
                )}

                {/* Research */}
                {!generating && displayResearch && (
                  <ResearchSection research={displayResearch} />
                )}

                {/* Drafts */}
                {!generating && displayDrafts && (
                  <div className="space-y-4">
                    <div className="flex items-center justify-between">
                      <h3 className="font-serif font-bold tracking-tight text-base">Platform Drafts</h3>
                      <span className="text-xs text-muted-foreground">{Object.values(platformToggles).filter(Boolean).length} of 4 selected</span>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {displayDrafts.linkedin_post && (
                        <DraftCard
                          platform="linkedin"
                          content={getContent('linkedin', 'content', displayDrafts.linkedin_post?.content ?? '')}
                          hashtags={displayDrafts.linkedin_post?.hashtags ?? ''}
                          characterCount={displayDrafts.linkedin_post?.character_count}
                          enabled={platformToggles.linkedin}
                          onToggle={() => setPlatformToggles(prev => ({ ...prev, linkedin: !prev.linkedin }))}
                          onContentChange={(val) => setContent('linkedin', 'content', val)}
                          scheduledTime={scheduledTimes.linkedin}
                          onScheduledTimeChange={(val) => setScheduledTimes(prev => ({ ...prev, linkedin: val }))}
                          publishStatus={publishStatuses.linkedin}
                        />
                      )}
                      {displayDrafts.x_post && (
                        <DraftCard
                          platform="x"
                          content={getContent('x', 'content', displayDrafts.x_post?.content ?? '')}
                          hashtags={displayDrafts.x_post?.hashtags ?? ''}
                          characterCount={displayDrafts.x_post?.character_count}
                          enabled={platformToggles.x}
                          onToggle={() => setPlatformToggles(prev => ({ ...prev, x: !prev.x }))}
                          onContentChange={(val) => setContent('x', 'content', val)}
                          scheduledTime={scheduledTimes.x}
                          onScheduledTimeChange={(val) => setScheduledTimes(prev => ({ ...prev, x: val }))}
                          publishStatus={publishStatuses.x}
                        />
                      )}
                      {displayDrafts.reddit_post && (
                        <DraftCard
                          platform="reddit"
                          content={getContent('reddit', 'body', displayDrafts.reddit_post?.body ?? '')}
                          title={getContent('reddit', 'title', displayDrafts.reddit_post?.title ?? '')}
                          subredditSuggestion={displayDrafts.reddit_post?.subreddit_suggestion ?? ''}
                          enabled={platformToggles.reddit}
                          onToggle={() => setPlatformToggles(prev => ({ ...prev, reddit: !prev.reddit }))}
                          onContentChange={(val) => setContent('reddit', 'body', val)}
                          onTitleChange={(val) => setContent('reddit', 'title', val)}
                          scheduledTime={scheduledTimes.reddit}
                          onScheduledTimeChange={(val) => setScheduledTimes(prev => ({ ...prev, reddit: val }))}
                          publishStatus={publishStatuses.reddit}
                        />
                      )}
                      {displayDrafts.threads_post && (
                        <DraftCard
                          platform="threads"
                          content={getContent('threads', 'content', displayDrafts.threads_post?.content ?? '')}
                          characterCount={displayDrafts.threads_post?.character_count}
                          enabled={platformToggles.threads}
                          onToggle={() => setPlatformToggles(prev => ({ ...prev, threads: !prev.threads }))}
                          onContentChange={(val) => setContent('threads', 'content', val)}
                          scheduledTime={scheduledTimes.threads}
                          onScheduledTimeChange={(val) => setScheduledTimes(prev => ({ ...prev, threads: val }))}
                          publishStatus={publishStatuses.threads}
                        />
                      )}
                    </div>
                    {/* Action Bar */}
                    <div className="flex items-center gap-3 pt-2">
                      <Button onClick={handlePublish} disabled={publishing} className="h-10 px-6">
                        {publishing ? (
                          <span className="flex items-center gap-2">
                            <HiOutlineRefresh size={16} className="animate-spin" />
                            Publishing...
                          </span>
                        ) : (
                          <span className="flex items-center gap-2">
                            <IoSend size={14} />
                            Publish Selected
                          </span>
                        )}
                      </Button>
                      <Button variant="outline" onClick={handleSaveDrafts} className="h-10 px-6">
                        <span className="flex items-center gap-2">
                          <HiOutlineCalendar size={14} />
                          Save as Drafts
                        </span>
                      </Button>
                    </div>
                  </div>
                )}

                {/* Empty State */}
                {!generating && !displayDrafts && (
                  <div className="border border-border bg-card p-12 text-center">
                    <HiOutlineDocumentText size={40} className="mx-auto text-muted-foreground/40 mb-4" />
                    <p className="font-serif font-bold tracking-tight text-base mb-2">Ready to create content</p>
                    <p className="text-sm text-muted-foreground leading-relaxed max-w-md mx-auto">Enter a topic above and click &ldquo;Generate Drafts&rdquo; to create platform-specific content powered by AI research and writing agents.</p>
                  </div>
                )}
              </div>
            )}

            {/* ============ CONTENT CALENDAR ============ */}
            {activeScreen === 'calendar' && (
              <div className="max-w-6xl mx-auto space-y-6">
                {/* Filters */}
                <div className="flex items-center justify-between flex-wrap gap-4 border border-border bg-card p-4">
                  <div className="flex items-center gap-4">
                    <span className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Platforms:</span>
                    {(['linkedin', 'x', 'reddit', 'threads'] as const).map(p => (
                      <label key={p} className="flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={calendarPlatformFilters[p]}
                          onChange={() => setCalendarPlatformFilters(prev => ({ ...prev, [p]: !prev[p] }))}
                          className="accent-current"
                        />
                        <span style={{ color: platformColor(p) }}>
                          <PlatformIcon platform={p} size={14} />
                        </span>
                        <span className="text-xs">{platformLabel(p)}</span>
                      </label>
                    ))}
                  </div>
                  <div className="flex items-center gap-2">
                    <Label className="text-xs text-muted-foreground">Status:</Label>
                    <select
                      value={calendarStatusFilter}
                      onChange={(e) => setCalendarStatusFilter(e.target.value)}
                      className="text-xs border border-border bg-background px-2 py-1.5 text-foreground"
                    >
                      <option value="all">All</option>
                      <option value="draft">Draft</option>
                      <option value="scheduled">Scheduled</option>
                      <option value="published">Published</option>
                      <option value="failed">Failed</option>
                    </select>
                  </div>
                </div>

                {displayCalendarPosts.length > 0 ? (
                  <CalendarGrid
                    posts={displayCalendarPosts}
                    onPostClick={setSelectedPost}
                    platformFilters={calendarPlatformFilters}
                    statusFilter={calendarStatusFilter}
                  />
                ) : (
                  <div className="border border-border bg-card p-12 text-center">
                    <HiOutlineCalendar size={40} className="mx-auto text-muted-foreground/40 mb-4" />
                    <p className="font-serif font-bold tracking-tight text-base mb-2">No posts yet</p>
                    <p className="text-sm text-muted-foreground mb-4 leading-relaxed">Head to Content Studio to create your first content.</p>
                    <Button variant="outline" onClick={() => setActiveScreen('studio')} className="h-9">
                      <span className="flex items-center gap-2">
                        <HiOutlinePencil size={14} />
                        Go to Content Studio
                      </span>
                    </Button>
                  </div>
                )}

                {/* Post Detail Slide-over */}
                {selectedPost && (
                  <>
                    <div className="fixed inset-0 bg-black/20 z-40" onClick={() => setSelectedPost(null)} />
                    <PostDetailPanel post={selectedPost} onClose={() => setSelectedPost(null)} />
                  </>
                )}
              </div>
            )}

            {/* ============ POST HISTORY ============ */}
            {activeScreen === 'history' && (
              <div className="max-w-5xl mx-auto space-y-6">
                {/* Filters */}
                <div className="border border-border bg-card p-4">
                  <div className="flex items-center gap-6 flex-wrap">
                    <div className="flex items-center gap-3">
                      <span className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Platforms:</span>
                      {(['linkedin', 'x', 'reddit', 'threads'] as const).map(p => (
                        <label key={p} className="flex items-center gap-1.5 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={historyPlatformFilter[p]}
                            onChange={() => setHistoryPlatformFilter(prev => ({ ...prev, [p]: !prev[p] }))}
                            className="accent-current"
                          />
                          <span style={{ color: platformColor(p) }}>
                            <PlatformIcon platform={p} size={14} />
                          </span>
                          <span className="text-xs">{platformLabel(p)}</span>
                        </label>
                      ))}
                    </div>
                    <div className="flex items-center gap-2">
                      <Label className="text-xs text-muted-foreground">Status:</Label>
                      <select
                        value={historyStatusFilter}
                        onChange={(e) => setHistoryStatusFilter(e.target.value)}
                        className="text-xs border border-border bg-background px-2 py-1.5 text-foreground"
                      >
                        <option value="all">All</option>
                        <option value="draft">Draft</option>
                        <option value="scheduled">Scheduled</option>
                        <option value="published">Published</option>
                        <option value="failed">Failed</option>
                      </select>
                    </div>
                    <div className="flex items-center gap-2">
                      <Label className="text-xs text-muted-foreground">From:</Label>
                      <Input type="date" value={historyDateFrom} onChange={(e) => setHistoryDateFrom(e.target.value)} className="text-xs h-8 w-auto border-border" />
                    </div>
                    <div className="flex items-center gap-2">
                      <Label className="text-xs text-muted-foreground">To:</Label>
                      <Input type="date" value={historyDateTo} onChange={(e) => setHistoryDateTo(e.target.value)} className="text-xs h-8 w-auto border-border" />
                    </div>
                  </div>
                </div>

                {historyPosts.length > 0 ? (
                  <div className="border border-border bg-card">
                    <div className="grid grid-cols-[100px_80px_1fr_100px] gap-4 px-5 py-3 border-b border-border bg-muted/30 text-xs font-medium text-muted-foreground uppercase tracking-wider">
                      <span>Date</span>
                      <span>Platform</span>
                      <span>Preview</span>
                      <span>Status</span>
                    </div>
                    {historyPosts.map(post => (
                      <div key={post.id}>
                        <button
                          onClick={() => setExpandedHistoryId(expandedHistoryId === post.id ? null : post.id)}
                          className="w-full grid grid-cols-[100px_80px_1fr_100px] gap-4 px-5 py-3 border-b border-border text-left hover:bg-muted/30 transition-colors items-center"
                        >
                          <span className="text-xs text-foreground">{post.date}</span>
                          <span style={{ color: platformColor(post.platform) }}>
                            <PlatformIcon platform={post.platform} size={16} />
                          </span>
                          <span className="text-sm text-foreground truncate">{post.title ?? (post.content?.substring(0, 80) ?? '')}{(post.content?.length ?? 0) > 80 ? '...' : ''}</span>
                          <Badge className={`text-[10px] justify-self-start ${statusBadgeClasses(post.status)}`}>{post.status}</Badge>
                        </button>
                        {expandedHistoryId === post.id && (
                          <div className="px-5 py-4 border-b border-border bg-muted/10 space-y-3">
                            {post.title && (
                              <div>
                                <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider mb-1">Title</p>
                                <p className="text-sm font-medium">{post.title}</p>
                              </div>
                            )}
                            <div>
                              <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider mb-1">Full Content</p>
                              <p className="text-sm leading-relaxed whitespace-pre-wrap">{post.content}</p>
                            </div>
                            {post.hashtags && (
                              <div>
                                <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider mb-1">Hashtags</p>
                                <p className="text-sm text-muted-foreground">{post.hashtags}</p>
                              </div>
                            )}
                            {post.errorMessage && (
                              <div>
                                <p className="text-xs font-medium text-red-600 uppercase tracking-wider mb-1">Error</p>
                                <p className="text-sm text-red-600">{post.errorMessage}</p>
                              </div>
                            )}
                            {post.publishedAt && (
                              <p className="text-xs text-muted-foreground">Published: {new Date(post.publishedAt).toLocaleString()}</p>
                            )}
                            {post.scheduledTime && (
                              <p className="text-xs text-muted-foreground">Scheduled: {post.scheduledTime}</p>
                            )}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="border border-border bg-card p-12 text-center">
                    <HiOutlineClipboardList size={40} className="mx-auto text-muted-foreground/40 mb-4" />
                    <p className="font-serif font-bold tracking-tight text-base mb-2">No posts yet</p>
                    <p className="text-sm text-muted-foreground mb-4 leading-relaxed">Generate and publish your first content from Content Studio.</p>
                    <Button variant="outline" onClick={() => setActiveScreen('studio')} className="h-9">
                      <span className="flex items-center gap-2">
                        <HiOutlinePencil size={14} />
                        Go to Content Studio
                      </span>
                    </Button>
                  </div>
                )}
              </div>
            )}
          </div>
        </main>
      </div>
    </PageErrorBoundary>
  )
}
