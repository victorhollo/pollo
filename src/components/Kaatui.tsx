// Jos näkymä kaatuu, tilalle tulee selitys ja tie eteenpäin tyhjän ruudun sijaan. Tiedot ovat selaimen muistissa, eivät näkymässä.
import { Component, type ReactNode } from 'react';
import { downloadBackup } from '../lib/backup';
import { BUILD, reloadSafely } from '../lib/pwa';
import { href } from '../lib/router';

/** `where`: osoite. Kun käyttäjä siirtyy muualle, yritetään taas. */
export class Kaatui extends Component<{ children: ReactNode; where: string }, { e: Error | null }> {
  state = { e: null as Error | null };
  static getDerivedStateFromError = (e: unknown) => ({ e: e instanceof Error ? e : new Error(String(e)) });
  componentDidUpdate(prev: { where: string }) {
    if (this.state.e && prev.where !== this.props.where) this.setState({ e: null });
  }
  render() {
    const { e } = this.state;
    if (!e) return this.props.children;
    const chunk = /dynamically imported|module script|Importing a module/i.test(e.message);
    return (
      <div className="narrow stack" role="alert">
        <h1>Tämä sivu ei auennut.</h1>
        <p className="lead" style={{ margin: 0 }}>
          {chunk ? 'Osa Pöllöstä jäi lataamatta. Tarkista verkkoyhteys ja lataa sivu uudelleen.' : 'Pöllössä on virhe. Muistiinpanosi ja korttisi ovat tallessa.'}
        </p>
        <div className="row">
          <button className="btn main" onClick={() => void reloadSafely()}>Lataa uudelleen</button>
          <a className="btn" href={href('')}>Etusivulle</a>
          <button className="btn ghost" onClick={() => void downloadBackup()}>Lataa varmuuskopio</button>
        </div>
        <details className="small muted">
          <summary>Virheen tiedot</summary>
          <p style={{ overflowWrap: 'anywhere' }}>{e.message}. {this.props.where || 'etusivu'}, versio {BUILD || 'kehitys'}</p>
        </details>
      </div>
    );
  }
}
