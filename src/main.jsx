import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App.jsx'
import Gate from './components/Gate.jsx'
import './styles/index.css'

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <Gate>
      <App />
    </Gate>
  </React.StrictMode>
)
