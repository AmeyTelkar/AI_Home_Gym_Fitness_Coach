import React from 'react'

export default class ChartErrorBoundary extends React.Component {
  constructor(props) {
    super(props)
    this.state = { hasError: false }
  }

  static getDerivedStateFromError() {
    return { hasError: true }
  }

  componentDidCatch(error, info) {
    console.error('Chart error:', error, info)
  }

  render() {
    if (this.state.hasError) {
      return (
        <div style={{
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          height: this.props.height || 200, color: '#888', fontSize: 13,
          background: '#1a1a1a', borderRadius: 12, border: '1px solid #2e2e2e',
        }}>
          Chart unavailable
        </div>
      )
    }
    return this.props.children
  }
}
