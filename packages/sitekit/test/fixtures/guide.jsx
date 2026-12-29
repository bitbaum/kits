import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { GuideCard } from '../../dist/guide/react.js';

const guides = {
  coach: {
    problem: 'Too much to remember?',
    steps: [
      {
        path: '/',
        spot: 'next',
        task: 'See who waits',
        text: 'The list says who waits, for how long and what they asked for. The oldest question is on top, so nobody is forgotten when the day gets full.',
        points: ['The oldest is on top'],
        try: 'Open one.',
      },
      { path: '/people', spot: 'person', task: 'Answer them', text: 'One press answers.' },
    ],
  },
};

function App() {
  const [path, setPath] = useState('/');
  return (
    <>
      <nav>
        <button onClick={() => setPath('/people')}>People</button>
        <button onClick={() => setPath('/other')}>Other</button>
      </nav>
      <div style={{ height: 1200 }} />
      {path === '/' && <p data-guide="next">Waiting</p>}
      {path === '/people' && <p data-guide="person">Amina</p>}
      <GuideCard
        guides={guides}
        offer="coach"
        label={() => 'Coach'}
        voice="/voice"
        isHere={(step) => step.path === path}
        go={(step) => setPath(step.path)}
      />
    </>
  );
}
createRoot(document.getElementById('root')).render(<App />);
