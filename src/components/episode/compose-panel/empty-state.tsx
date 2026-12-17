import { motion } from 'framer-motion'
import { Clapperboard } from 'lucide-react'

export function ComposeEmptyState() {
  return (
    <div className="flex-1 flex items-center justify-center p-6">
      <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="text-center max-w-md">
        <div className="mx-auto size-16 rounded-full bg-muted flex items-center justify-center mb-5">
          <Clapperboard className="size-8 text-muted-foreground/50" />
        </div>
        <h2 className="text-lg font-semibold mb-2">视频合成</h2>
        <p className="text-sm text-muted-foreground">请先在之前的步骤中完成视频生成，然后在此进行合成与导出</p>
      </motion.div>
    </div>
  )
}
