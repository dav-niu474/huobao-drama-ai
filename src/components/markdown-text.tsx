'use client'

import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import type { Components } from 'react-markdown'

const components: Components = {
  h1: ({ children }) => <h1 className="mb-1.5 text-sm font-semibold">{children}</h1>,
  h2: ({ children }) => <h2 className="mb-1.5 text-sm font-semibold">{children}</h2>,
  h3: ({ children }) => <h3 className="mb-1 text-xs font-semibold">{children}</h3>,
  h4: ({ children }) => <h4 className="mb-1 text-xs font-medium">{children}</h4>,
  p: ({ children }) => <p className="mb-1.5 last:mb-0">{children}</p>,
  ul: ({ children }) => <ul className="mb-1.5 list-disc space-y-0.5 pl-4 last:mb-0">{children}</ul>,
  ol: ({ children }) => <ol className="mb-1.5 list-decimal space-y-0.5 pl-4 last:mb-0">{children}</ol>,
  li: ({ children }) => <li className="pl-0.5">{children}</li>,
  table: ({ children }) => <div className="mb-1.5 overflow-x-auto last:mb-0"><table className="w-full border-collapse text-xs">{children}</table></div>,
  th: ({ children }) => <th className="border border-border px-2 py-1 text-left text-xs font-medium">{children}</th>,
  td: ({ children }) => <td className="border border-border px-2 py-1 text-xs">{children}</td>,
  strong: ({ children }) => <strong className="font-semibold">{children}</strong>,
  code: ({ children, className }) => <code className={`font-mono text-[11px] ${className ?? ''}`}>{children}</code>,
  pre: ({ children }) => <pre className="mb-1.5 overflow-x-auto rounded bg-muted/50 p-2 font-mono text-[11px] last:mb-0">{children}</pre>,
  a: ({ children, href }) => {
    const safeHref = href && /^https?:\/\//i.test(href) ? href : undefined
    if (!safeHref) return <span>{children}</span>
    return <a href={safeHref} target="_blank" rel="noreferrer" className="text-primary underline underline-offset-2">{children}</a>
  },
  blockquote: ({ children }) => <blockquote className="mb-1.5 border-l-2 border-border pl-2 text-muted-foreground last:mb-0">{children}</blockquote>,
  hr: () => <hr className="my-2 border-border" />,
}

export function MarkdownText({ children, className }: { children: string; className?: string }) {
  return <div className={`text-xs leading-5 text-foreground ${className ?? ''}`}><ReactMarkdown remarkPlugins={[remarkGfm]} components={components}>{children}</ReactMarkdown></div>
}
