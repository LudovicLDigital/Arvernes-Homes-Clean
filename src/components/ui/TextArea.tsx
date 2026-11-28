/** Zone de texte multiligne avec libellé (même style que TextField). */
import { useId, type TextareaHTMLAttributes } from 'react'

interface Props extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  label: string
}

export function TextArea({ label, className = '', ...rest }: Props) {
  const id = useId()
  return (
    <div className={`flex flex-col gap-1 ${className}`}>
      <label htmlFor={id} className="text-sm font-medium text-zinc-600 dark:text-zinc-400">
        {label}
      </label>
      <textarea
        id={id}
        rows={3}
        {...rest}
        className="rounded-xl bg-white px-4 py-3 text-base ring-1 ring-zinc-300 outline-none focus:ring-2 focus:ring-accent-600 dark:bg-zinc-900 dark:ring-zinc-700"
      />
    </div>
  )
}
