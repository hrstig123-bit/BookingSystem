import { useState, type FormEvent } from 'react'
import { Link, Navigate, useParams } from 'react-router-dom'
import {
  getConversation,
  getConversationMessages,
  getCustomer,
  getLastMessage,
} from '../data/selectors'
import { firstName } from '../lib/names'
import { useWorkspace } from '../store/WorkspaceProvider'
import type { Message } from '../types'

export function MessagesPage() {
  const { conversationId } = useParams()
  const { data } = useWorkspace()
  const selected = conversationId ? getConversation(data, conversationId) : undefined

  if (conversationId && !selected) {
    return <Navigate to="/beskeder" replace />
  }

  return (
    <div className="stack">
      <header className="page-header">
        <p className="eyebrow">Beskeder</p>
        <h1>Indbakke</h1>
      </header>

      <div className={`split${selected ? ' split--open' : ''}`}>
        <section className="panel inbox">
          <ul className="list">
            {data.conversations.map((conversation) => {
              const customer = getCustomer(data, conversation.customerId)
              const lastMessage = getLastMessage(data, conversation.id)
              const isActive = conversation.id === selected?.id

              return (
                <li key={conversation.id}>
                  <Link
                    to={`/beskeder/${conversation.id}`}
                    className={`list-row${isActive ? ' list-row--active' : ''}`}
                  >
                    <div className="list-row__body">
                      <p className="list-row__title">
                        {customer?.name ?? 'Kunde'}
                        {conversation.unread ? <span className="dot" aria-label="Ulæst" /> : null}
                      </p>
                      <p className="list-row__meta">{lastMessage?.body}</p>
                    </div>
                    <span className="list-row__value">{lastMessage?.sentAt}</span>
                  </Link>
                </li>
              )
            })}
          </ul>
        </section>

        {selected ? (
          <ConversationThread key={selected.id} conversationId={selected.id} />
        ) : (
          <section className="panel empty-panel">
            <p>{data.conversations.length === 0 ? 'Du har ingen beskeder endnu.' : 'Vælg en samtale for at læse beskederne.'}</p>
          </section>
        )}
      </div>
    </div>
  )
}

function ConversationThread({ conversationId }: { conversationId: string }) {
  const { data, sendMessage, setConversationHandler } = useWorkspace()
  const conversation = getConversation(data, conversationId)
  const customer = conversation ? getCustomer(data, conversation.customerId) : undefined
  const thread = getConversationMessages(data, conversationId)
  const [draft, setDraft] = useState('')

  if (!conversation) {
    return null
  }

  function handleSend(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    sendMessage(conversationId, draft, 'owner')
    setDraft('')
  }

  function handleAiReply() {
    const name = firstName(customer?.name ?? 'der')
    sendMessage(
      conversationId,
      `Hej ${name}. Tak for din besked. Vi har noteret det og vender tilbage, hvis der er brug for mere.`,
      'ai',
    )
  }

  return (
    <section className="panel thread">
      <div className="panel__header">
        <div>
          <h2>
            {customer ? (
              <Link to={`/kunder/${customer.id}`} className="text-link text-link--ink">
                {customer.name}
              </Link>
            ) : (
              'Samtale'
            )}
          </h2>
          <p className="thread__status">
            {conversation.handledBy === 'owner'
              ? 'Du har overtaget samtalen'
              : 'AI styrer samtalen'}
          </p>
        </div>
        <div className="thread__actions">
          {conversation.handledBy === 'ai' ? (
            <button
              type="button"
              className="ghost-button"
              onClick={() => setConversationHandler(conversationId, 'owner')}
            >
              Overtag samtale
            </button>
          ) : null}
          <Link to="/beskeder" className="text-link thread__back">
            Tilbage
          </Link>
        </div>
      </div>

      <ol className="thread__messages">
        {thread.map((message) => (
          <li
            key={message.id}
            className={`bubble${message.sender === 'business' ? ' bubble--out' : ''}${
              message.author === 'owner' ? ' bubble--owner' : ''
            }${message.author === 'ai' ? ' bubble--ai' : ''}`}
          >
            <p>{message.body}</p>
            <span>{messageMeta(message, customer?.name, data.business.name)}</span>
          </li>
        ))}
      </ol>

      <form className="composer" onSubmit={handleSend}>
        <label className="sr-only" htmlFor={`reply-${conversationId}`}>
          Skriv en besked
        </label>
        <textarea
          id={`reply-${conversationId}`}
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          placeholder="Skriv en manuel besked til kunden…"
          rows={3}
        />
        <div className="composer__actions">
          {conversation.handledBy === 'ai' ? (
            <button type="button" className="ghost-button" onClick={handleAiReply}>
              Send AI-svar
            </button>
          ) : null}
          <button type="submit" className="primary-button" disabled={!draft.trim()}>
            Send
          </button>
        </div>
      </form>
    </section>
  )
}

function messageMeta(message: Message, customerName: string | undefined, businessName: string) {
  if (message.author === 'owner') {
    return `Manuel besked · ${businessName} · ${message.sentAt}`
  }

  if (message.author === 'ai') {
    return `AI-svar · ${message.sentAt}`
  }

  return `${customerName ?? 'Kunde'} · ${message.sentAt}`
}
