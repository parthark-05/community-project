import { useEffect, useRef } from 'react'
import startFluidCursor from '../hooks/useFluidCursor'

function FluidCursor() {
  const canvasRef = useRef(null)

  useEffect(() => {
    let stopFluidCursor = () => {}
    const initFrame = requestAnimationFrame(() => {
      try {
        stopFluidCursor = startFluidCursor(canvasRef.current)
      } catch (error) {
        console.warn('Fluid cursor is unavailable in this browser.', error)
      }
    })

    return () => {
      cancelAnimationFrame(initFrame)
      stopFluidCursor()
    }
  }, [])

  return (
    <div className="fluid-cursor-layer" aria-hidden="true">
      <canvas id="fluid" ref={canvasRef} />
    </div>
  )
}

export default FluidCursor
