import React from 'react'

export default function StatsCards({ stats }) {
  if (!stats) return null

  const cards = [
    {
      label: 'Avg Score',
      value: stats.avg_form_score || 0,
      suffix: '',
      color:
        stats.avg_form_score > 80
          ? '#1D9E75'
          : stats.avg_form_score > 60
          ? '#BA7517'
          : '#E24B4A',
      icon: '📊',
    },
    {
      label: 'Sessions',
      value: stats.total_sessions || 0,
      suffix: '',
      color: '#1D9E75',
      icon: '🏃',
    },
    {
      label: 'Total Reps',
      value: stats.total_reps || 0,
      suffix: '',
      color: '#1D9E75',
      icon: '🔄',
    },
    {
      label: 'This Week',
      value: stats.avg_form_score_this_week || 0,
      suffix: '',
      color:
        stats.avg_form_score_this_week > 80
          ? '#1D9E75'
          : stats.avg_form_score_this_week > 60
          ? '#BA7517'
          : '#E24B4A',
      icon: '📈',
    },
  ]

  return (
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
      {cards.map((card, idx) => (
        <div
          key={card.label}
          className="glass-card p-5 animate-slide-up"
          style={{ animationDelay: `${idx * 60}ms` }}
        >
          <div className="flex items-center justify-between mb-3">
            <span className="text-2xl">{card.icon}</span>
            <span className="text-[10px] text-text2 uppercase tracking-wider">
              {card.label}
            </span>
          </div>
          <div
            className="text-3xl font-black score-number"
            style={{ color: card.color }}
          >
            {typeof card.value === 'number' ? Math.round(card.value) : card.value}
            {card.suffix}
          </div>
        </div>
      ))}
    </div>
  )
}
