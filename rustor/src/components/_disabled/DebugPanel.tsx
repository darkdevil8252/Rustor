import React, { useState, useEffect, useCallback } from 'react'
import { useDebugStore, LaunchConfiguration, Breakpoint, Variable, StackFrame, Thread, Scope, WatchExpression, ConsoleOutput } from '../store/debug'
import { useUIStore } from '../store/ui'

interface DebugPanelProps {
  onClose?: () => void
}

const DebugPanel: React.FC<DebugPanelProps> = ({ onClose }) => {
  const {
    sessions,
    activeSessionId,
    breakpoints,
    variables,
    watchExpressions,
    callStack,
    threads,
    scopes,
    activeThreadId,
    activeFrameId,
    isDebugging,
    launchConfigurations,
    selectedConfiguration,
    consoleOutput,
    loading,
    error,
    loadLaunchConfigurations,
    startDebugging,
    stopDebugging,
    setBreakpoints,
    toggleBreakpoint,
    clearBreakpoints,
    continue: continueDebug,
    stepNext,
    stepIn,
    stepOut,
    pause,
    getStackTrace,
    getScopes,
    getVariables,
    setVariable,
    getThreads,
    evaluate,
    addWatchExpression,
    removeWatchExpression,
    updateWatchExpression,
    evaluateWatchExpressions,
    setActiveSession,
    setActiveThread,
    setActiveFrame,
    addConsoleOutput,
    clearConsoleOutput,
    setSelectedConfiguration,
  } = useDebugStore()

  const { setActivePanelTab } = useUIStore()
  const [activeTab, setActiveTab] = useState<'variables' | 'watch' | 'callstack' | 'breakpoints' | 'console'>('variables')
  const [watchExpression, setWatchExpression] = useState('')
  const [consoleFilter, setConsoleFilter] = useState<'all' | 'stdout' | 'stderr' | 'error'>('all')
  const [hoveredVariable, setHoveredVariable] = useState<Variable | null>(null)

  // Load configurations on mount
  useEffect(() => {
    loadLaunchConfigurations()
  }, [loadLaunchConfigurations])

  // Auto-refresh when session changes
  useEffect(() => {
    if (activeSessionId) {
      getThreads(activeSessionId)
      evaluateWatchExpressions(activeSessionId, activeFrameId || undefined)
    }
  }, [activeSessionId, activeFrameId, getThreads, evaluateWatchExpressions])

  // Listen for DAP events
  useEffect(() => {
    // This would connect to Tauri events for real-time updates
  }, [])

  const activeSession = sessions.find(s => s.id === activeSessionId)
  const activeThread = threads.find(t => t.id === activeThreadId)
  const activeFrame = callStack.find(f => f.id === activeFrameId)

  const handleStartDebugging = async (config: LaunchConfiguration) => {
    try {
      const sessionId = await startDebugging(config)
      setActiveSession(sessionId)
      clearConsoleOutput()
    } catch (err) {
      console.error('Failed to start debugging:', err)
    }
  }

  const handleStopDebugging = async () => {
    if (activeSessionId) {
      await stopDebugging(activeSessionId)
    }
  }

  const handleRestartDebugging = async () => {
    if (activeSessionId && selectedConfiguration) {
      await stopDebugging(activeSessionId, true)
      setTimeout(() => {
        if (selectedConfiguration) {
          handleStartDebugging(selectedConfiguration)
        }
      }, 500)
    }
  }

  const handleContinue = () => {
    if (activeSessionId && activeThreadId) {
      continueDebug(activeSessionId, activeThreadId)
    }
  }

  const handleStepNext = () => {
    if (activeSessionId && activeThreadId) {
      stepNext(activeSessionId, activeThreadId)
    }
  }

  const handleStepIn = () => {
    if (activeSessionId && activeThreadId) {
      stepIn(activeSessionId, activeThreadId)
    }
  }

  const handleStepOut = () => {
    if (activeSessionId && activeThreadId) {
      stepOut(activeSessionId, activeThreadId)
    }
  }

  const handlePause = () => {
    if (activeSessionId && activeThreadId) {
      pause(activeSessionId, activeThreadId)
    }
  }

  const handleAddWatch = () => {
    if (watchExpression.trim()) {
      addWatchExpression(watchExpression.trim())
      setWatchExpression('')
    }
  }

  const handleVariableChange = async (varRef: number, name: string, newValue: string) => {
    if (activeSessionId) {
      await setVariable(activeSessionId, varRef, name, newValue)
    }
  }

  const formatVariableValue = (variable: Variable) => {
    if (variable.variablesReference > 0) {
      return variable.value || '{...}'
    }
    return variable.value
  }

  const renderVariables = () => {
    if (!activeFrameId) return (
      <div className="text-center py-8 text-gray-500 dark:text-gray-400">
        <p>Select a stack frame to view variables</p>
      </div>
    )

    const frameVariables = variables[activeFrameId.toString()] || []
    const scopeVariables = scopes.flatMap(scope => 
      variables[scope.variablesReference.toString()] || []
    )

    const allVariables = [...frameVariables, ...scopeVariables]

    if (allVariables.length === 0) {
      return (
        <div className="text-center py-8 text-gray-500 dark:text-gray-400">
          <p>No variables in current scope</p>
        </div>
      )
    }

    return (
      <div className="space-y-1">
        {allVariables.map((variable, index) => (
          <VariableRow
            key={`${variable.name}-${index}`}
            variable={variable}
            onChange={(value) => handleVariableChange(variable.variablesReference, variable.name, value)}
            onHover={setHoveredVariable}
          />
        ))}
      </div>
    )
  }

  const renderWatch = () => {
    if (watchExpressions.length === 0) {
      return (
        <div className="flex flex-col h-full">
          <div className="p-4 text-center text-gray-500 dark:text-gray-400">
            <p className="mb-2">No watch expressions</p>
            <div className="flex gap-2 justify-center">
              <input
                type="text"
                value={watchExpression}
                onChange={e => setWatchExpression(e.target.value)}
                onKeyDown={e => e.key === 'Enter' && handleAddWatch()}
                placeholder="Add watch expression..."
                className="px-3 py-1.5 text-sm border border-gray-300 dark:border-gray-600 rounded bg-white dark:bg-gray-800 w-64"
              />
              <button
                onClick={handleAddWatch}
                className="px-3 py-1.5 text-sm bg-blue-600 text-white rounded hover:bg-blue-700"
              >
                Add
              </button>
            </div>
          </div>
        </div>
      )
    }

    return (
      <div className="flex flex-col h-full">
        <div className="p-4 border-b border-gray-200 dark:border-gray-700">
          <div className="flex gap-2">
            <input
              type="text"
              value={watchExpression}
              onChange={e => setWatchExpression(e.target.value)}
              onKeyDown={e => e.key === 'Enter' && handleAddWatch()}
              placeholder="Add watch expression..."
              className="flex-1 px-3 py-1.5 text-sm border border-gray-300 dark:border-gray-600 rounded bg-white dark:bg-gray-800"
            />
            <button
              onClick={handleAddWatch}
              className="px-3 py-1.5 text-sm bg-blue-600 text-white rounded hover:bg-blue-700"
            >
              Add
            </button>
          </div>
        </div>
        <div className="flex-1 overflow-y-auto space-y-1 p-2">
          {watchExpressions.map((watch, index) => (
            <WatchExpressionRow
              key={index}
              watch={watch}
              index={index}
              onUpdate={(expr) => updateWatchExpression(index, expr)}
              onRemove={() => removeWatchExpression(index)}
            />
          ))}
        </div>
      </div>
    )
  }

  const renderCallStack = () => {
    if (callStack.length === 0) {
      return (
        <div className="text-center py-8 text-gray-500 dark:text-gray-400">
          <p>No call stack available</p>
          <p className="text-sm">Start debugging to see call stack</p>
        </div>
      )
    }

    return (
      <div className="space-y-1 p-2">
        {threads.map(thread => (
          <div key={thread.id} className="space-y-1">
            <div
              className={`px-2 py-1 rounded cursor-pointer ${activeThreadId === thread.id
                ? 'bg-blue-100 dark:bg-blue-900/30'
                : 'hover:bg-gray-100 dark:hover:bg-gray-800'
              }`}
              onClick={() => setActiveThread(thread.id)}
            >
              <span className="font-medium">{thread.name}</span>
              <span className="text-xs text-gray-500 ml-2">Thread #{thread.id}</span>
            </div>
            {activeThreadId === thread.id && (
              <div className="ml-4 space-y-1">
                {callStack.map(frame => (
                  <StackFrameRow
                    key={frame.id}
                    frame={frame}
                    isActive={activeFrameId === frame.id}
                    onClick={() => setActiveFrame(frame.id)}
                  />
                ))}
              </div>
            )}
          </div>
        ))}
      </div>
    )
  }

  const renderBreakpoints = () => {
    const allBreakpoints = Object.entries(breakpoints).flatMap(([file, bps]) =>
      bps.map(bp => ({ ...bp, file }))
    )

    if (allBreakpoints.length === 0) {
      return (
        <div className="text-center py-8 text-gray-500 dark:text-gray-400">
          <p>No breakpoints set</p>
          <p className="text-sm">Click in the editor gutter to add breakpoints</p>
        </div>
      )
    }

    return (
      <div className="space-y-1 p-2">
        {allBreakpoints.map((bp, index) => (
          <BreakpointRow
            key={`${bp.file}-${bp.line}-${index}`}
            breakpoint={bp}
            onToggle={() => toggleBreakpoint(bp.file, bp.line, bp.condition)}
            onRemove={() => clearBreakpoints(bp.file)}
          />
        ))}
      </div>
    )
  }

  const renderConsole = () => {
    const filteredOutput = consoleOutput.filter(output => {
      if (consoleFilter === 'all') return true
      return output.type === consoleFilter
    })

    return (
      <div className="flex flex-col h-full bg-black text-green-300 font-mono text-sm">
        <div className="flex items-center gap-2 p-2 border-b border-gray-700">
          <select
            value={consoleFilter}
            onChange={e => setConsoleFilter(e.target.value as any)}
            className="px-2 py-1 text-xs bg-gray-800 border border-gray-600 rounded text-white"
          >
            <option value="all">All</option>
            <option value="stdout">Stdout</option>
            <option value="stderr">Stderr</option>
            <option value="error">Errors</option>
          </select>
          <button
            onClick={clearConsoleOutput}
            className="px-2 py-1 text-xs bg-gray-800 border border-gray-600 rounded hover:bg-gray-700"
          >
            Clear
          </button>
        </div>
        <div className="flex-1 overflow-y-auto p-2 space-y-1">
          {filteredOutput.map((output, index) => (
            <div
              key={index}
              className={`whitespace-pre-wrap ${output.type === 'error' ? 'text-red-400' : ''} ${output.type === 'stderr' ? 'text-yellow-400' : ''}`}
            >
              {output.content}
            </div>
          ))}
        </div>
      </div>
    )
  }

  return (
    <div className="flex flex-col h-full">
      {/* Toolbar */}
      <div className="flex items-center justify-between p-2 border-b border-gray-200 dark:border-gray-700">
        <div className="flex items-center gap-2">
          {!isDebugging ? (
            <div className="flex items-center gap-2">
              <select
                value={selectedConfiguration?.name || ''}
                onChange={e => {
                  const config = launchConfigurations.find(c => c.name === e.target.value)
                  setSelectedConfiguration(config || null)
                }}
                className="px-2 py-1 text-sm border border-gray-300 dark:border-gray-600 rounded bg-white dark:bg-gray-800 min-w-[200px]"
                disabled={loading}
              >
                <option value="">Select configuration...</option>
                {launchConfigurations.map(config => (
                  <option key={config.name} value={config.name}>
                    {config.name}
                  </option>
                ))}
              </select>
              <button
                onClick={() => selectedConfiguration && handleStartDebugging(selectedConfiguration)}
                disabled={!selectedConfiguration || loading}
                className="p-2 bg-green-600 text-white rounded hover:bg-green-700 disabled:opacity-50"
                title="Start Debugging"
              >
                <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 20 20">
                  <path d="M8 4.5a.5.5 0 01.5-.5h7a.5.5 0 01.5.5v11a.5.5 0 01-.5.5h-7a.5.5 0 01-.5-.5v-11z" />
                </svg>
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-1">
              <button
                onClick={handleContinue}
                className="p-2 bg-green-600 text-white rounded hover:bg-green-700"
                title="Continue (F5)"
              >
                <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 20 20">
                  <path d="M8 4.5a.5.5 0 01.5-.5h7a.5.5 0 01.5.5v11a.5.5 0 01-.5.5h-7a.5.5 0 01-.5-.5v-11z" />
                </svg>
              </button>
              <button
                onClick={handlePause}
                className="p-2 bg-yellow-600 text-white rounded hover:bg-yellow-700"
                title="Pause"
              >
                <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 20 20">
                  <path d="M6 4a2 2 0 00-2 2v8a2 2 0 002 2h8a2 2 0 002-2V6a2 2 0 00-2-2H6z" />
                </svg>
              </button>
              <button
                onClick={handleStepNext}
                className="p-2 bg-blue-600 text-white rounded hover:bg-blue-700"
                title="Step Over (F10)"
              >
                <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 20 20">
                  <path d="M10 3a1 1 0 011 1v5h5a1 1 0 110 2h-5v5a1 1 0 11-2 0v-5H4a1 1 0 110-2h5V4a1 1 0 011-1z" />
                </svg>
              </button>
              <button
                onClick={handleStepIn}
                className="p-2 bg-blue-600 text-white rounded hover:bg-blue-700"
                title="Step Into (F11)"
              >
                <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 20 20">
                  <path d="M10 3a1 1 0 011 1v5h5a1 1 0 110 2h-5v5a1 1 0 11-2 0v-5H4a1 1 0 110-2h5V4a1 1 0 011-1z" />
                  <path d="M6 10h8" stroke="currentColor" strokeWidth="1.5" />
                </svg>
              </button>
              <button
                onClick={handleStepOut}
                className="p-2 bg-blue-600 text-white rounded hover:bg-blue-700"
                title="Step Out (Shift+F11)"
              >
                <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 20 20">
                  <path d="M10 3a1 1 0 011 1v5h5a1 1 0 110 2h-5v5a1 1 0 11-2 0v-5H4a1 1 0 110-2h5V4a1 1 0 011-1z" />
                  <path d="M14 10H6" stroke="currentColor" strokeWidth="1.5" />
                </svg>
              </button>
              <button
                onClick={handleRestartDebugging}
                className="p-2 bg-purple-600 text-white rounded hover:bg-purple-700"
                title="Restart (Ctrl+Shift+F5)"
              >
                <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 20 20">
                  <path d="M4 2a1 1 0 011 1v2.101a7.002 7.002 0 0111.601 2.566 1 1 0 11-1.885 1.66A5.002 5.002 0 005.999 7H9a1 1 0 010 2H4a1 1 0 01-1-1V3a1 1 0 011-1zm.008 9.057a1 1 0 011.276.61A5.002 5.002 0 0014.001 13H11a1 1 0 110-2h5a1 1 0 011 1v2a1 1 0 01-1 1h-2.101a7.002 7.002 0 01-11.601-2.566 1 1 0 01.61-1.276z" />
                </svg>
              </button>
              <button
                onClick={handleStopDebugging}
                className="p-2 bg-red-600 text-white rounded hover:bg-red-700"
                title="Stop (Shift+F5)"
              >
                <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 20 20">
                  <path d="M6 4a2 2 0 00-2 2v8a2 2 0 002 2h8a2 2 0 002-2V6a2 2 0 00-2-2H6z" />
                </svg>
              </button>
            </div>
          )}
        </div>
        
        <div className="flex items-center gap-1">
          {(['variables', 'watch', 'callstack', 'breakpoints', 'console'] as const).map(tab => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              className={`px-3 py-1 text-xs font-medium rounded ${activeTab === tab
                ? 'bg-blue-100 dark:bg-blue-900/30 text-blue-700 dark:text-blue-400'
                : 'text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-300'
              }`}
            >
              {tab.charAt(0).toUpperCase() + tab.slice(1)}
            </button>
          ))}
        </div>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-hidden">
        {activeTab === 'variables' && renderVariables()}
        {activeTab === 'watch' && renderWatch()}
        {activeTab === 'callstack' && renderCallStack()}
        {activeTab === 'breakpoints' && renderBreakpoints()}
        {activeTab === 'console' && renderConsole()}
      </div>

      {error && (
        <div className="p-3 bg-red-50 dark:bg-red-900/30 border border-red-200 dark:border-red-800 text-red-700 dark:text-red-400 text-sm">
          {error}
        </div>
      )}
    </div>
  )
}

// Variable Row Component
interface VariableRowProps {
  variable: Variable
  onChange: (value: string) => void
  onHover: (variable: Variable | null) => void
}

const VariableRow: React.FC<VariableRowProps> = ({ variable, onChange, onHover }) => {
  const [expanded, setExpanded] = useState(false)
  const [editing, setEditing] = useState(false)
  const [editValue, setEditValue] = useState(variable.value)

  const hasChildren = variable.variablesReference > 0
  const children = hasChildren ? '(...)' : ''

  return (
    <div
      className="flex items-center gap-2 px-2 py-1 hover:bg-gray-100 dark:hover:bg-gray-800 rounded"
      onMouseEnter={() => onHover(variable)}
      onMouseLeave={() => onHover(null)}
    >
      {hasChildren && (
        <button
          onClick={e => { e.stopPropagation(); setExpanded(!expanded) }}
          className="p-0.5 text-gray-500 hover:text-gray-700 dark:hover:text-gray-300"
        >
          {expanded ? '▼' : '▶'}
        </button>
      )}
      {!hasChildren && <div className="w-5"></div>}
      <span className="font-mono text-sm text-gray-700 dark:text-gray-300 flex-1 truncate">
        {variable.name}
      </span>
      <span className="text-xs text-gray-400 dark:text-gray-500 px-1.5 py-0.5 bg-gray-100 dark:bg-gray-800 rounded">
        {variable.type || 'auto'}
      </span>
      {editing ? (
        <input
          type="text"
          value={editValue}
          onChange={e => setEditValue(e.target.value)}
          onBlur={() => { onChange(editValue); setEditing(false) }}
          onKeyDown={e => e.key === 'Enter' && (onChange(editValue), setEditing(false))}
          className="flex-1 px-2 py-1 text-sm border border-blue-500 rounded bg-white dark:bg-gray-800"
          autoFocus
        />
      ) : (
        <span
          onDoubleClick={() => setEditing(true)}
          className="font-mono text-sm text-gray-900 dark:text-gray-100 flex-1 truncate cursor-text"
        >
          {formatValue(variable.value)} {children}
        </span>
      )}
    </div>
  )
}

const formatValue = (value: string) => {
  if (value.startsWith('"') && value.endsWith('"')) {
    return value
  }
  if (value === 'true' || value === 'false') {
    return `<span class="text-blue-600 dark:text-blue-400">${value}</span>`
  }
  if (/^-?\d+$/.test(value)) {
    return `<span class="text-purple-600 dark:text-purple-400">${value}</span>`
  }
  if (value === 'null' || value === 'undefined') {
    return `<span class="text-gray-500 dark:text-gray-400">${value}</span>`
  }
  return value
}

// Watch Expression Row
interface WatchExpressionRowProps {
  watch: WatchExpression
  index: number
  onUpdate: (expr: string) => void
  onRemove: () => void
}

const WatchExpressionRow: React.FC<WatchExpressionRowProps> = ({ watch, index, onUpdate, onRemove }) => {
  const [editing, setEditing] = useState(false)
  const [editValue, setEditValue] = useState(watch.expression)

  return (
    <div className="flex items-center gap-2 px-2 py-1 hover:bg-gray-100 dark:hover:bg-gray-800 rounded">
      {editing ? (
        <input
          type="text"
          value={editValue}
          onChange={e => setEditValue(e.target.value)}
          onBlur={() => { onUpdate(editValue); setEditing(false) }}
          onKeyDown={e => e.key === 'Enter' && (onUpdate(editValue), setEditing(false))}
          className="flex-1 px-2 py-1 text-sm border border-blue-500 rounded bg-white dark:bg-gray-800"
          autoFocus
        />
      ) : (
        <span
          onDoubleClick={() => setEditing(true)}
          className="font-mono text-sm text-gray-900 dark:text-gray-100 flex-1 truncate cursor-text"
        >
          {watch.expression}
        </span>
      )}
      {watch.value !== undefined && (
        <span className="font-mono text-sm text-gray-700 dark:text-gray-300 flex-1 truncate">
          = {watch.value}
        </span>
      )}
      {watch.error && (
        <span className="text-xs text-red-500 dark:text-red-400 px-1.5 py-0.5 bg-red-50 dark:bg-red-900/30 rounded">
          {watch.error}
        </span>
      )}
      <button
        onClick={onRemove}
        className="p-1 text-gray-400 hover:text-red-500"
        title="Remove"
      >
        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
        </svg>
      </button>
    </div>
  )
}

// Stack Frame Row
interface StackFrameRowProps {
  frame: StackFrame
  isActive: boolean
  onClick: () => void
}

const StackFrameRow: React.FC<StackFrameRowProps> = ({ frame, isActive, onClick }) => {
  const fileName = frame.source?.path?.split('/').pop() || frame.source?.name || 'unknown'
  
  return (
    <div
      className={`px-2 py-1 rounded cursor-pointer ${isActive
        ? 'bg-blue-100 dark:bg-blue-900/30'
        : 'hover:bg-gray-100 dark:hover:bg-gray-800'
      }`}
      onClick={onClick}
    >
      <span className="font-medium">{frame.name}</span>
      <span className="text-xs text-gray-500 ml-2">
        {fileName}:{frame.line}:{frame.column}
      </span>
    </div>
  )
}

// Breakpoint Row
interface BreakpointRowProps {
  breakpoint: Breakpoint & { file: string }
  onToggle: () => void
  onRemove: () => void
}

const BreakpointRow: React.FC<BreakpointRowProps> = ({ breakpoint, onToggle, onRemove }) => {
  const fileName = breakpoint.file.split('/').pop() || breakpoint.file
  
  return (
    <div className="flex items-center gap-2 px-2 py-1 hover:bg-gray-100 dark:hover:bg-gray-800 rounded">
      <button
        onClick={onToggle}
        className={`w-4 h-4 rounded border-2 flex-shrink-0 ${breakpoint.verified
          ? 'bg-red-500 border-red-500'
          : 'bg-gray-300 border-gray-300'
        }`}
      />
      <div className="flex-1 min-w-0" onClick={onToggle}>
        <div className="font-mono text-sm text-gray-900 dark:text-gray-100 truncate">
          {fileName}:{breakpoint.line}
        </div>
        {breakpoint.condition && (
          <div className="text-xs text-gray-500 dark:text-gray-400 truncate">
            Condition: {breakpoint.condition}
          </div>
        )}
      </div>
      <button
        onClick={onRemove}
        className="p-1 text-gray-400 hover:text-red-500"
        title="Remove"
      >
        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
        </svg>
      </button>
    </div>
  )
}

export default DebugPanel