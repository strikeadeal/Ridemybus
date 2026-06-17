import styles from './Choice.module.css';

export interface ChoiceProps {
  label: string;
  onClick: () => void;
  tone?: 'red' | 'black' | 'neutral';
  disabled?: boolean;
}

export function Choice({ label, onClick, tone = 'neutral', disabled = false }: ChoiceProps) {
  const toneClass =
    tone === 'red' ? styles.red :
    tone === 'black' ? styles.black :
    '';

  return (
    <button
      type="button"
      className={`${styles.button} ${toneClass}`}
      onClick={onClick}
      disabled={disabled}
    >
      {label}
    </button>
  );
}
