import { createRoot } from 'react-dom/client';
import './style.css';

function App() {
  return (
    <main>
      <svg width="56" viewBox="0 0 48 56" aria-hidden="true">
        <path fill="#b83f57" d="M24 1Q3 25 3 34a21 21 0 0 0 42 0Q45 25 24 1"/>
        <path fill="none" stroke="white" strokeWidth="3" strokeLinecap="round"
          strokeLinejoin="round" d="M10 34h8l4-9 5 16 4-7h7"/>
      </svg>
      <h1>Sweety</h1>
      <p>Your blood glucose tracker is coming soon.</p>
    </main>
  );
}

createRoot(document.getElementById('root')).render(<App />);
