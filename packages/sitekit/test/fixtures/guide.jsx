import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { GuideFilm } from '../../dist/guide/react.js';

const guides = {
  coach: {
    problem: 'Too much to remember?',
    steps: [
      {
        path: '/',
        spot: 'next',
        shots: ['why', 'answer'],
        task: 'See who waits',
        text: 'The list says who waits and for how long. The answer is already written.',
        try: 'Open one.',
      },
      {
        as: 'client',
        path: '/people',
        spot: 'person',
        task: 'Answer them',
        text: 'One press answers.',
      },
    ],
  },
};
const card = { padding: 20, margin: '0 16px 16px', borderRadius: 16, background: '#fff' };
const Filler = ({ n }) =>
  Array.from({ length: n }, (_, i) => (
    <div key={i} style={card}>
      <b>Something else {i + 1}</b>
      <p>Another part of the page.</p>
    </div>
  ));

function App() {
  const [path, setPath] = useState('/');
  return (
    <div style={{ font: '16px system-ui', background: '#eef3f2' }}>
      <nav>
        <button onClick={() => setPath('/people')}>People</button>
        <button onClick={() => setPath('/other')}>Other</button>
      </nav>
      <Filler n={9} />
      {path === '/' && (
        <section data-guide="next" style={card}>
          <h2 data-guide="why other">Amina waits since Monday</h2>
          <p>She asked about the kitchen job.</p>
          <p data-guide="answer">Hello Amina, thank you for asking. The place is still free.</p>
        </section>
      )}
      {path === '/people' && (
        <p data-guide="person" style={card}>
          Amina
        </p>
      )}
      <Filler n={2} />
      <GuideFilm
        guides={guides}
        offer="coach"
        label={(id) => (id === 'coach' ? 'Coach' : 'Client')}
        voice="/voice"
        isHere={(step) => step.path === path}
        go={(step) => setPath(step.path)}
        remember={window.location.search === '?remember'}
      />
    </div>
  );
}
createRoot(document.getElementById('root')).render(<App />);
