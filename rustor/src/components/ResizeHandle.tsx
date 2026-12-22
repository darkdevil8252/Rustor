import React, { useCallback, useEffect, useRef, useState } from 'react'

export interface ResizeHandleProps {
  /**
   * 'horizontal' resizes left/right columns (ew-resize `<->` cursor).
   * 'vertical' resizes top/bottom rows (ns-resize `↕` cursor).
   */
  direction: 'horizontal' | 'vertical'
  onResize: (delta: number, clientPos: number) => void
  onResizeStart?: () => void
  onResizeEnd?: () => void
  onReset?: () => void
  ariaLabel?: string
  testId?: string
  className?: string
}

export function ResizeHandle({
  direction,
  onResize,
  onResizeStart,
  onResizeEnd,
  onReset,
  ariaLabel,
  testId,
  className = '',
}: ResizeHandleProps) {
  const [isDragging, setIsDragging] = useState(false)
  const lastPosRef = useRef<number>(0)
  const onResizeRef = useRef(onResize)
  onResizeRef.current = onResize
  const onResizeEndRef = useRef(onResizeEnd)
  onResizeEndRef.current = onResizeEnd

  const isHorizontal = direction === 'horizontal'
  const cursorStyle = isHorizontal ? 'ew-resize' : 'ns-resize'

  const stopDragging = useCallback(() => {
    setIsDragging(false)
    if (typeof document !== 'undefined') {
      document.body.style.cursor = ''
      document.body.style.userSelect = ''
    }
    onResizeEndRef.current?.()
  }, [])

  useEffect(() => {
    if (!isDragging) return

    const handleMouseMove = (e: MouseEvent) => {
      const current = isHorizontal ? e.clientX : e.clientY
      const delta = current - lastPosRef.current
      lastPosRef.current = current
      if (delta !== 0) {
        onResizeRef.current(delta, current)
      }
    }

    const handleMouseUp = () => {
      stopDragging()
    }

    if (typeof document !== 'undefined') {
      document.body.style.cursor = cursorStyle
      document.body.style.userSelect = 'none'
    }

    window.addEventListener('mousemove', handleMouseMove)
    window.addEventListener('mouseup', handleMouseUp)
    window.addEventListener('blur', handleMouseUp)

    return () => {
      window.removeEventListener('mousemove', handleMouseMove)
      window.removeEventListener('mouseup', handleMouseUp)
      window.removeEventListener('blur', handleMouseUp)
      if (typeof document !== 'undefined') {
        document.body.style.cursor = ''
        document.body.style.userSelect = ''
      }
    }
  }, [isDragging, isHorizontal, cursorStyle, stopDragging])

  const handleMouseDown = (e: React.MouseEvent) => {
    if (e.button !== 0) return
    e.preventDefault()
    e.stopPropagation()
    lastPosRef.current = isHorizontal ? e.clientX : e.clientY
    setIsDragging(true)
    onResizeStart?.()
  }

  const handleKeyDown = (e: React.KeyboardEvent) => {
    const step = e.shiftKey ? 48 : 16
    if (isHorizontal) {
      if (e.key === 'ArrowRight') {
        e.preventDefault()
        onResize(step, 0)
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault()
        onResize(-step, 0)
      }
    } else {
      if (e.key === 'ArrowDown') {
        e.preventDefault()
        onResize(step, 0)
      } else if (e.key === 'ArrowUp') {
        e.preventDefault()
        onResize(-step, 0)
      }
    }
    if (e.key === 'Home' && onReset) {
      e.preventDefault()
      onReset()
    }
  }

  return (
    <>
      {isDragging && (
        <div
          aria-hidden="true"
          style={{ cursor: cursorStyle }}
          className="fixed inset-0 z-[100]"
        />
      )}
      <div
        role="separator"
        tabIndex={0}
        data-testid={testId}
        aria-label={ariaLabel || (isHorizontal ? 'Resize pane width' : 'Resize pane height')}
        aria-orientation={isHorizontal ? 'vertical' : 'horizontal'}
        onMouseDown={handleMouseDown}
        onDoubleClick={e => {
          e.preventDefault()
          onReset?.()
        }}
        onKeyDown={handleKeyDown}
        style={{ cursor: cursorStyle }}
        className={`group relative z-30 flex-shrink-0 select-none outline-none ${
          isHorizontal ? 'w-2 -mx-1 h-full' : 'h-2 -my-1 w-full'
        } ${className}`}
      >
        <div
          className={`pointer-events-none absolute transition-colors duration-75 ${
            isHorizontal
              ? 'inset-y-0 left-1/2 -translate-x-1/2 w-[3px]'
              : 'inset-x-0 top-1/2 -translate-y-1/2 h-[3px]'
          } ${
            isDragging
              ? 'bg-accent-blue'
              : 'bg-transparent group-hover:bg-accent-blue/80 group-focus-visible:bg-accent-blue'
          }`}
        />
      </div>
    </>
  )
}

export default ResizeHandle
