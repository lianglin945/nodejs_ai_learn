import { useEffect, useMemo, useRef, useState } from 'react'
import './App.css'

const STORAGE_KEY = 'todo-reminder-items'
const FILTERS = ['全部', '待办', '已完成']
const PRIORITIES = {
  high: '高',
  normal: '中',
  low: '低',
}

function formatDateTime(value) {
  if (!value) return '未设置'

  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '时间无效'

  return new Intl.DateTimeFormat('zh-CN', {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date)
}

function getReminderStatus(item, now) {
  if (!item.remindAt || item.completed) return 'calm'

  const remindTime = new Date(item.remindAt).getTime()
  if (Number.isNaN(remindTime)) return 'calm'

  const diff = remindTime - now
  if (diff <= 0) return 'due'
  if (diff <= 1000 * 60 * 30) return 'soon'
  return 'calm'
}

function App() {
  const [items, setItems] = useState(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY)
      return saved ? JSON.parse(saved) : []
    } catch {
      return []
    }
  })
  const [title, setTitle] = useState('')
  const [note, setNote] = useState('')
  const [remindAt, setRemindAt] = useState('')
  const [priority, setPriority] = useState('normal')
  const [filter, setFilter] = useState('全部')
  const [now, setNow] = useState(Date.now())
  const notifiedIds = useRef(new Set())

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(items))
  }, [items])

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 30 * 1000)
    return () => window.clearInterval(timer)
  }, [])

  useEffect(() => {
    if (!('Notification' in window) || Notification.permission !== 'granted') {
      return
    }

    items.forEach((item) => {
      if (
        item.remindAt &&
        !item.completed &&
        new Date(item.remindAt).getTime() <= now &&
        !notifiedIds.current.has(item.id)
      ) {
        notifiedIds.current.add(item.id)
        new Notification('待办提醒', {
          body: item.title,
        })
      }
    })
  }, [items, now])

  const stats = useMemo(() => {
    const active = items.filter((item) => !item.completed).length
    const due = items.filter((item) => getReminderStatus(item, now) === 'due').length
    const done = items.length - active
    return { active, due, done, total: items.length }
  }, [items, now])

  const visibleItems = useMemo(() => {
    return [...items]
      .filter((item) => {
        if (filter === '待办') return !item.completed
        if (filter === '已完成') return item.completed
        return true
      })
      .sort((a, b) => {
        if (a.completed !== b.completed) return Number(a.completed) - Number(b.completed)
        const aTime = a.remindAt ? new Date(a.remindAt).getTime() : Number.MAX_SAFE_INTEGER
        const bTime = b.remindAt ? new Date(b.remindAt).getTime() : Number.MAX_SAFE_INTEGER
        return aTime - bTime
      })
  }, [filter, items])

  function addItem(event) {
    event.preventDefault()
    const cleanTitle = title.trim()
    if (!cleanTitle) return

    setItems((current) => [
      {
        id: crypto.randomUUID(),
        title: cleanTitle,
        note: note.trim(),
        remindAt,
        priority,
        completed: false,
        createdAt: new Date().toISOString(),
      },
      ...current,
    ])
    setTitle('')
    setNote('')
    setRemindAt('')
    setPriority('normal')
  }

  async function enableNotifications() {
    if ('Notification' in window && Notification.permission === 'default') {
      await Notification.requestPermission()
      setNow(Date.now())
    }
  }

  function toggleItem(id) {
    setItems((current) =>
      current.map((item) =>
        item.id === id ? { ...item, completed: !item.completed } : item,
      ),
    )
  }

  function deleteItem(id) {
    notifiedIds.current.delete(id)
    setItems((current) => current.filter((item) => item.id !== id))
  }

  const notificationReady =
    'Notification' in window && Notification.permission === 'granted'

  return (
    <main className="app-shell">
      <section className="topbar" aria-label="待办事项概览">
        <div>
          <p className="eyebrow">Todo Reminder</p>
          <h1>待办事项提醒工具</h1>
        </div>
        <div className="stats" aria-label="任务统计">
          <span>
            <strong>{stats.active}</strong> 待办
          </span>
          <span>
            <strong>{stats.due}</strong> 到期
          </span>
          <span>
            <strong>{stats.done}</strong> 完成
          </span>
        </div>
      </section>

      <section className="workspace">
        <form className="composer" onSubmit={addItem}>
          <label>
            事项
            <input
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              placeholder="例如：18:00 检查部署日志"
            />
          </label>

          <label>
            备注
            <textarea
              value={note}
              onChange={(event) => setNote(event.target.value)}
              placeholder="补充地点、链接或检查项"
              rows="4"
            />
          </label>

          <div className="form-grid">
            <label>
              提醒时间
              <input
                type="datetime-local"
                value={remindAt}
                onChange={(event) => setRemindAt(event.target.value)}
              />
            </label>

            <label>
              优先级
              <select value={priority} onChange={(event) => setPriority(event.target.value)}>
                {Object.entries(PRIORITIES).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="actions">
            <button type="submit">添加待办</button>
            {!notificationReady && 'Notification' in window ? (
              <button type="button" className="secondary" onClick={enableNotifications}>
                开启通知
              </button>
            ) : null}
          </div>
        </form>

        <section className="list-panel" aria-label="待办列表">
          <div className="list-header">
            <div>
              <p className="eyebrow">Tasks</p>
              <h2>{stats.total} 个事项</h2>
            </div>
            <div className="filters" role="tablist" aria-label="筛选待办">
              {FILTERS.map((item) => (
                <button
                  key={item}
                  type="button"
                  className={filter === item ? 'active' : ''}
                  onClick={() => setFilter(item)}
                >
                  {item}
                </button>
              ))}
            </div>
          </div>

          <div className="task-list">
            {visibleItems.length === 0 ? (
              <div className="empty-state">
                <h3>还没有事项</h3>
                <p>添加一个任务，并设置提醒时间。</p>
              </div>
            ) : (
              visibleItems.map((item) => {
                const status = getReminderStatus(item, now)
                return (
                  <article
                    className={`task-card ${item.completed ? 'completed' : ''} ${status}`}
                    key={item.id}
                  >
                    <button
                      type="button"
                      className="check"
                      aria-label={item.completed ? '标记为未完成' : '标记为完成'}
                      onClick={() => toggleItem(item.id)}
                    >
                      {item.completed ? '✓' : ''}
                    </button>
                    <div className="task-content">
                      <div className="task-title-row">
                        <h3>{item.title}</h3>
                        <span className={`priority ${item.priority}`}>
                          {PRIORITIES[item.priority]}
                        </span>
                      </div>
                      {item.note ? <p>{item.note}</p> : null}
                      <div className="meta">
                        <span>{formatDateTime(item.remindAt)}</span>
                        {status === 'due' ? <strong>已到期</strong> : null}
                        {status === 'soon' ? <strong>即将提醒</strong> : null}
                      </div>
                    </div>
                    <button
                      type="button"
                      className="delete"
                      aria-label="删除待办"
                      onClick={() => deleteItem(item.id)}
                    >
                      删除
                    </button>
                  </article>
                )
              })
            )}
          </div>
        </section>
      </section>
    </main>
  )
}

export default App
