import type { Dispatch, SetStateAction } from 'react'
import type { useToast } from '@/hooks/use-toast'

export type WorkbenchSetter<T> = Dispatch<SetStateAction<T>>
export type WorkbenchRef<T> = { current: T }
export type WorkbenchToast = ReturnType<typeof useToast>['toast']
