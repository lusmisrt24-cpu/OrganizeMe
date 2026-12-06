
import { useState, useRef, useEffect } from 'react'
import { Send, Sparkles, Bot, User, Trash2 } from 'lucide-react'

const API = import.meta.env.VITE_API_URL || 'http://localhost:5000/api'

const suggestions = [
  'Help me plan my study day',
  'How should I prepare for my exams?',
  'Give me a realistic study timetable',
  'How can I stop procrastinating?'
]

export default function AIAssistant() {
  const [messages, setMessages] = useState([
    {
      role: 'assistant',
      content: "Hii! I'm your OrganizeMe AI assistant. 💗 What would you like help with today?"
    }
  ])
  const [input, setInput] = useState('')
  const [loading, setLoading] = useState(false)
  const bottomRef = useRef(null)

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages, loading])

  async function sendMessage(text = input) {
    const message = text.trim()
    if (!message || loading) return

    setMessages(prev => [...prev, { role: 'user', content: message }])
    setInput('')
    setLoading(true)

    try {
      const response = await fetch(`${API}/ai/chat`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message })
      })

      const data = await response.json()

      if (!response.ok) {
        throw new Error(data.error || 'Something went wrong.')
      }

      setMessages(prev => [
        ...prev,
        { role: 'assistant', content: data.reply || 'I could not generate a reply.' }
      ])
    } catch (error) {
      setMessages(prev => [
        ...prev,
        {
          role: 'assistant',
          content: `Sorry, I couldn't respond. ${error.message}`
        }
      ])
    } finally {
      setLoading(false)
    }
  }

  function clearChat() {
    setMessages([
      {
        role: 'assistant',
        content: "Fresh start! 💗 What can I help you with?"
      }
    ])
  }

  return (
    <div className="ai-page">
      <div className="ai-header">
        <div className="ai-heading">
          <div className="ai-avatar">
            <Sparkles size={22} />
          </div>
          <div>
            <h2>OrganizeMe AI</h2>
            <p>Your personal study companion</p>
          </div>
        </div>

        <button className="ai-clear-btn" onClick={clearChat} disabled={loading}>
          <Trash2 size={16} />
          Clear chat
        </button>
      </div>

      <div className="ai-chat">
        {messages.length === 1 && (
          <div className="ai-welcome">
            <Sparkles size={30} />
            <h2>What shall we work on today?</h2>
            <p>Ask me about studying, planning, exams or staying organized.</p>

            <div className="ai-suggestions">
              {suggestions.map((suggestion, index) => (
                <button
                  key={index}
                  onClick={() => sendMessage(suggestion)}
                >
                  {suggestion}
                </button>
              ))}
            </div>
          </div>
        )}

        {messages.map((message, index) => (
          <div
            key={index}
            className={`ai-message ${message.role === 'user' ? 'user-message' : 'assistant-message'}`}
          >
            <div className="ai-message-icon">
              {message.role === 'user' ? <User size={17} /> : <Bot size={17} />}
            </div>
            <div className="ai-message-content">
              <span>{message.role === 'user' ? 'You' : 'OrganizeMe AI'}</span>
              <p>{message.content}</p>
            </div>
          </div>
        ))}

        {loading && (
          <div className="ai-message assistant-message">
            <div className="ai-message-icon"><Bot size={17} /></div>
            <div className="ai-message-content">
              <span>OrganizeMe AI</span>
              <p className="ai-typing">Thinking...</p>
            </div>
          </div>
        )}

        <div ref={bottomRef} />
      </div>

      <form
        className="ai-input-area"
        onSubmit={event => {
          event.preventDefault()
          sendMessage()
        }}
      >
        <input
          value={input}
          onChange={event => setInput(event.target.value)}
          placeholder="Ask me anything..."
          disabled={loading}
        />
        <button type="submit" disabled={!input.trim() || loading}>
          <Send size={18} />
        </button>
      </form>

      <p className="ai-footer-note">
        Powered by OrganizeMe AI
      </p>
    </div>
  )
}
