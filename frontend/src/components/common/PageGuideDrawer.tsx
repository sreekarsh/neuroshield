import { useEffect, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { BookOpen, HelpCircle, Lightbulb, Sparkles, X } from 'lucide-react'
import { PAGE_GUIDES } from '@/config/pageGuides'

export function PageGuideButton() {
  const { pathname } = useLocation()
  const [open, setOpen] = useState(false)

  const guideConfig = PAGE_GUIDES[pathname]

  useEffect(() => {
    if (!open) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [open])

  if (!guideConfig) return null

  const { title, badge, guide } = guideConfig

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex items-center gap-1.5 rounded-xl border border-slate-800 bg-[#0b0f19] px-3 py-1.5 text-xs font-medium text-slate-200 transition-colors hover:border-cyan-500/50 hover:text-white"
      >
        <HelpCircle className="h-3.5 w-3.5 text-cyan-400" />
        <span>How It Works</span>
      </button>

      {open && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div
            className="fixed inset-0 bg-black/70 backdrop-blur-sm transition-opacity"
            onClick={() => setOpen(false)}
          />
          <aside
            aria-label={`${title} Guide`}
            className="relative z-10 flex h-full w-full max-w-[460px] flex-col border-l border-slate-800 bg-[#05050A] shadow-2xl"
          >
            {/* Header */}
            <div className="flex items-start justify-between gap-4 border-b border-slate-800/80 bg-[#0b0f19] px-6 py-5">
              <div>
                <div className="inline-flex items-center gap-1.5 rounded-full border border-cyan-500/30 bg-cyan-500/10 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-cyan-300">
                  <BookOpen className="h-3 w-3" />
                  {badge}
                </div>
                <h2 className="mt-2 font-display text-lg font-bold text-white">{title}</h2>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close guide"
                className="rounded-lg border border-slate-800 bg-[#05050A] p-1.5 text-slate-400 transition-colors hover:border-slate-700 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Body */}
            <div className="flex-1 space-y-6 overflow-y-auto px-6 py-5 text-sm">
              {/* 1. Executive Overview */}
              <section className="space-y-2">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-cyan-400">
                  1. Executive Overview
                </h3>
                <p className="leading-relaxed text-slate-300">{guide.overview}</p>
              </section>

              {/* 2. Step-by-Step Workflow */}
              <section className="space-y-2.5">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-violet-400">
                  2. Step-by-Step Workflow
                </h3>
                <ol className="space-y-2.5">
                  {guide.steps.map((step, idx) => (
                    <li
                      key={idx}
                      className="flex items-start gap-3 rounded-xl border border-slate-800/80 bg-[#0b0f19] p-3"
                    >
                      <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-violet-500/20 font-mono text-[11px] font-bold text-violet-300">
                        {idx + 1}
                      </span>
                      <span className="text-xs leading-relaxed text-slate-300">{step}</span>
                    </li>
                  ))}
                </ol>
              </section>

              {/* 3. Key Metrics & Visuals Explained */}
              <section className="space-y-2.5">
                <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-emerald-400">
                  <Sparkles className="h-3.5 w-3.5" />
                  3. Key Metrics &amp; Visuals Explained
                </h3>
                <div className="space-y-2">
                  {guide.metrics.map((m) => (
                    <div
                      key={m.label}
                      className="rounded-xl border border-slate-800/80 bg-[#0b0f19] px-3.5 py-2.5"
                    >
                      <div className="text-xs font-semibold text-white">{m.label}</div>
                      <div className="mt-0.5 text-xs leading-relaxed text-slate-400">{m.description}</div>
                    </div>
                  ))}
                </div>
              </section>

              {/* 4. Pro Tip / Real-World SOC Context */}
              <section className="rounded-xl border border-amber-500/25 bg-amber-500/[0.06] p-4">
                <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-amber-300">
                  <Lightbulb className="h-3.5 w-3.5" />
                  4. Pro Tip · SOC Context
                </div>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-300">{guide.proTip}</p>
              </section>
            </div>
          </aside>
        </div>
      )}
    </>
  )
}
