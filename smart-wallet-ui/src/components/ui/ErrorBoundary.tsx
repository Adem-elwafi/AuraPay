import { Component, type ContextType, type ErrorInfo, type ReactNode } from "react";
import LanguageContext from "../../context/LanguageContext";
import type { Language } from "../../lib/i18n";
import { captureException } from "../../lib/telemetry";
import { ErrorState } from "./StateViews";

export interface ErrorBoundaryProps {
  children: ReactNode;
  title?: string;
  message?: string;
  retryLabel?: string;
  onReset?: () => void;
  /** Replaces the default fallback UI entirely. */
  fallback?: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

const DEFAULT_TEXT: Record<Language, { title: string; message: string }> = {
  fr: { title: "Une erreur est survenue", message: "Cette section n’a pas pu s’afficher." },
  en: { title: "Something went wrong", message: "This section could not be displayed." },
  ar: { title: "حدث خطأ", message: "تعذر عرض هذا القسم." },
};

/** Contains render errors of its subtree. Works with or without a LanguageProvider. */
export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  static contextType = LanguageContext;
  declare context: ContextType<typeof LanguageContext>;

  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("[ErrorBoundary]", error, info.componentStack);
    captureException(error, { componentStack: info.componentStack });
  }

  private reset = () => {
    this.props.onReset?.();
    this.setState({ hasError: false });
  };

  render() {
    const { children, title, message, retryLabel, fallback } = this.props;
    if (!this.state.hasError) return children;
    if (fallback !== undefined) return fallback;

    const text = DEFAULT_TEXT[this.context?.language ?? "fr"];
    return (
      <ErrorState
        title={title ?? text.title}
        message={message ?? text.message}
        retryLabel={retryLabel}
        onRetry={this.reset}
      />
    );
  }
}

export default ErrorBoundary;
