// Shown instead of a blank page when a screen breaks, or when a game cannot be downloaded.
import { Component, type ReactNode } from 'react';
import { MainButton } from './ui.tsx';

export class Trouble extends Component<{ children: ReactNode }, { broken: boolean }> {
  state = { broken: false };

  static getDerivedStateFromError() {
    return { broken: true };
  }

  render() {
    if (!this.state.broken) return this.props.children;
    // Full page loads on purpose: a browser can remember a failed download until the page is opened again.
    return (
      <main role="alert" className="mx-auto grid min-h-dvh max-w-sm content-center gap-3 p-5 text-center">
        <h1 className="text-3xl font-bold">That did not load</h1>
        <p>Check your internet and try again.</p>
        <MainButton onClick={() => location.reload()}>Try again</MainButton>
        <button onClick={() => location.assign('/')} className="btn-second min-h-13 w-full px-4 text-xl">
          Home
        </button>
      </main>
    );
  }
}
