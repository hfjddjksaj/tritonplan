import { Component, type ReactNode } from 'react';

/**
 * Around a piece of decoration: whatever throws inside is simply not drawn, and the planner around it carries on.
 * (`ErrorBoundary` is the page's last line and answers with a reload screen; decoration is never worth one.)
 */
export class SkinBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true };
  }

  render(): ReactNode {
    return this.state.failed ? null : this.props.children;
  }
}
