// Switch between the designs while the team decides which one to keep.
import { LOOKS, LOOK_IDS, look, picture, setLook } from '../looks.ts';
import { go } from './router.ts';

export function DesignsScreen() {
  return (
    <main className="designs">
      {LOOK_IDS.map((id) => (
        <button
          key={id}
          aria-pressed={id === look}
          onClick={() => {
            setLook(id);
            go('/');
          }}
          style={{ backgroundImage: `url(${picture(id, 'bg')})` }}
        >
          <img src={picture(id, 'body')} alt="" />
          <span style={{ fontFamily: `"${LOOKS[id].font}"`, background: LOOKS[id].dark }}>
            <b>{LOOKS[id].name}</b>
            <small>{LOOKS[id].about}</small>
          </span>
        </button>
      ))}
    </main>
  );
}
