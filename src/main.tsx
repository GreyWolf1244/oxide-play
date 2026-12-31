import React from 'react'
import ReactDOM from 'react-dom/client'
import 'katex/dist/katex.min.css'
import './styles/app.css'
import './styles/paper.css'
import './styles/design.css'
import App from './App'
import { initNative } from './lib/native'
import { initCloud } from './lib/cloud'

initNative()
initCloud()

ReactDOM.createRoot(document.getElementById('root')!).render(<React.StrictMode><App /></React.StrictMode>)
