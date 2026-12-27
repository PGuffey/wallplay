import { createRoot } from 'react-dom/client'
import { App } from './control/App'
import { outputWindow } from './output/main'
import './control/style.css'

if (location.hash === '#output') outputWindow()
else createRoot(document.getElementById('root')!).render(<App />)
