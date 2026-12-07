import { useMemo } from 'react'
import { useAppStore } from '@/store'
import { useNow } from '@/lib/window-activity/use-now'
import { AgentStateDot, agentStateLabel } from '@/components/agent/status/AgentStateDot'
import { agentChildRowName } from '@/components/agent/status/agent-child-row-text'
import { chatPaneKey } from '../../../../shared/agent-session/view/chat-pane-address'
import {
  AGENT_STATUS_STALE_AFTER_MS,
  isAgentStatusFresh
} from '../../../../shared/agent-status/contracts/agent-status-freshness'
import {
  agentChildRowContextForParent,
  type AgentChildRowModel
} from '../../../../shared/agent-status/presentation/agent-child-row-model'
import { buildRunningAgentChildRowModels } from '../../../../shared/agent-status/presentation/running-agent-child-rows'
import type { Bot } from '../../../../shared/bot-types'
import type { BotChatTreeChat } from '../../../../shared/bots/bot-chat-tree'
import { openBotSubagent } from './bot-session-open'

const NO_WORKERS: readonly AgentChildRowModel[] = []

export function useBotSidebarNativeWorkers(chat: BotChatTreeChat): readonly AgentChildRowModel[] {
  const paneKey = chatPaneKey(chat.liveSessionId ?? chat.chatId)
  const parent = useAppStore((state) =>
    chat.closed ? undefined : state.agentStatusByPaneKey.get(paneKey)
  )
  const now = useNow(30_000, Boolean(parent?.children?.length || parent?.subagents?.length))
  return useMemo(() => {
    if (!parent?.structuredHostOwned) {
      return NO_WORKERS
    }
    const fresh = isAgentStatusFresh(parent, now, AGENT_STATUS_STALE_AFTER_MS)
    return buildRunningAgentChildRowModels(parent, agentChildRowContextForParent(parent, fresh))
  }, [parent, now])
}

export function BotSidebarNativeWorkers({
  bot,
  sessionId,
  workers
}: {
  bot: Bot
  sessionId: string
  workers: readonly AgentChildRowModel[]
}): React.JSX.Element {
  return (
    <>
      {workers.map((worker) => {
        const name = agentChildRowName(worker)
        return (
          <button
            key={worker.id}
            type="button"
            aria-label={`${name} · ${agentStateLabel(worker.displayState)}`}
            className="flex h-6 min-w-0 cursor-pointer items-center gap-1.5 rounded-md px-1 text-left text-xs text-muted-foreground outline-none hover:bg-sidebar-accent focus-visible:ring-[3px] focus-visible:ring-ring/50"
            onClick={() => {
              if (worker.providerId) {
                openBotSubagent(bot, sessionId, worker.providerId)
              }
            }}
          >
            <AgentStateDot state={worker.displayState} size="sm" title={null} />
            <span className="truncate">{name}</span>
          </button>
        )
      })}
    </>
  )
}
