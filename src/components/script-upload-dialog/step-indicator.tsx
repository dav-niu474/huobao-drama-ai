import { ChevronRight } from 'lucide-react'

export function StepIndicator({ current }: { current: number }) {
  const steps = ['上传文件', 'AI解析', '确认创建']
  return (
    <div className="flex items-center gap-2 pb-2">
      {steps.map((label, i) => (
        <div key={i} className="flex items-center gap-2">
          <div
            className={`w-2.5 h-2.5 rounded-full transition-colors ${
              i < current ? 'bg-green-500' : i === current ? 'bg-primary' : 'bg-border'
            }`}
          />
          <span
            className={`text-xs ${
              i < current ? 'text-green-600' : i === current ? 'text-foreground' : 'text-muted-foreground'
            }`}
          >
            {i < current && '✓ '}{label}
          </span>
          {i < steps.length - 1 && (
            <ChevronRight className="size-3 text-muted-foreground/50" />
          )}
        </div>
      ))}
    </div>
  )
}
