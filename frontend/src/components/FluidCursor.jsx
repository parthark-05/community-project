import { useEffect, useRef } from 'react'
import startFluidCursor from '../hooks/useFluidCursor'

function FluidCursor({ insideModal = false }) {
  const canvasRef = useRef(null)

  useEffect(() => {
    const mobileQuery = window.matchMedia('(max-width: 767px), (pointer: coarse)')
    let stopFluidCursor = () => {}
    let initFrame = 0
    const updateCursor = () => {
      cancelAnimationFrame(initFrame)
      stopFluidCursor()
      stopFluidCursor = () => {}
      if (mobileQuery.matches) return
      initFrame = requestAnimationFrame(() => {
        try {
          stopFluidCursor = startFluidCursor(canvasRef.current)
        } catch (error) {
          console.warn('Fluid cursor is unavailable in this browser.', error)
        }
      })
    }
    updateCursor()
    mobileQuery.addEventListener('change', updateCursor)

    return () => {
      mobileQuery.removeEventListener('change', updateCursor)
      cancelAnimationFrame(initFrame)
      stopFluidCursor()
    }
  }, [])

  return (
    <div className={`fluid-cursor-layer${insideModal ? ' fluid-cursor-modal' : ''}`} aria-hidden="true">
      <canvas id="fluid" ref={canvasRef} />
    </div>
  )
}

export default FluidCursor
