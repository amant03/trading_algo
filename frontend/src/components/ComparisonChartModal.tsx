import Modal from './Modal';
import ComparisonChart, { type ComparisonSubject } from './ComparisonChart';

export default function ComparisonChartModal({
  open,
  onClose,
  title,
  eyebrow,
  primary,
  secondary,
  note,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  eyebrow?: string;
  primary: ComparisonSubject | null;
  secondary: ComparisonSubject | null;
  note?: string | null;
}) {
  return (
    <Modal open={open && Boolean(primary && secondary)} onClose={onClose} title={title} eyebrow={eyebrow} className="cmp-modal">
      {primary && secondary ? (
        <>
          <ComparisonChart primary={primary} secondary={secondary} initialRange="1y" />
          {note ? <p className="hint cmp-modal-note">{note}</p> : null}
        </>
      ) : null}
    </Modal>
  );
}
