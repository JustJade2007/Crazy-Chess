import React, { useMemo, useState } from 'react';
import type { GameStateSnapshot, SeatId } from '../../shared/engine/types.js';
import { PieceSvg } from './PieceSvg.js';

interface ChessBoardProps {
  snapshot: GameStateSnapshot;
  yourSeat: SeatId | null;
  flipped: boolean;
  interactive: boolean;
  onMove: (from: string, to: string, promotion?: string) => void;
}

export const ChessBoard: React.FC<ChessBoardProps> = ({
  snapshot,
  yourSeat,
  flipped,
  interactive,
  onMove,
}) => {
  const [selectedSq, setSelectedSq] = useState<string | null>(null);
  const [dragFrom, setDragFrom] = useState<string | null>(null);
  const [pendingPromotion, setPendingPromotion] = useState<{
    from: string;
    to: string;
    options: string[];
  } | null>(null);

  const { topology, board, legalMoves, lastMove, inCheckSeat, activeSeat } = snapshot;

  const canAct = interactive && yourSeat !== null && activeSeat === yourSeat && snapshot.outcome.status === 'ongoing';

  const legalTargets = useMemo(() => {
    if (!selectedSq || !canAct) return new Map<string, string[] | undefined>();
    const map = new Map<string, string[] | undefined>();
    for (const opt of legalMoves[selectedSq] ?? []) {
      map.set(opt.to, opt.promotion);
    }
    return map;
  }, [selectedSq, legalMoves, canAct]);

  const rowIndices = useMemo(() => {
    const arr = Array.from({ length: topology.rows }, (_, i) => i);
    return flipped ? [...arr].reverse() : arr;
  }, [topology.rows, flipped]);

  const colIndices = useMemo(() => {
    const arr = Array.from({ length: topology.cols }, (_, i) => i);
    return flipped ? [...arr].reverse() : arr;
  }, [topology.cols, flipped]);

  const attemptMove = (from: string, to: string) => {
    const opts = legalMoves[from] ?? [];
    const match = opts.find((o) => o.to === to);
    if (!match) return false;
    if (match.promotion && match.promotion.length > 0) {
      setPendingPromotion({ from, to, options: match.promotion });
      return true;
    }
    onMove(from, to);
    setSelectedSq(null);
    return true;
  };

  const handleSquareClick = (sq: string, pieceOwner?: SeatId) => {
    if (!canAct) return;

    if (selectedSq && legalTargets.has(sq)) {
      attemptMove(selectedSq, sq);
      return;
    }

    if (pieceOwner === yourSeat && (legalMoves[sq]?.length ?? 0) > 0) {
      setSelectedSq(selectedSq === sq ? null : sq);
    } else {
      setSelectedSq(null);
    }
  };

  return (
    <div className="board-wrapper">
      <div
        className="chess-grid"
        style={{
          gridTemplateColumns: `repeat(${topology.cols}, 1fr)`,
          gridTemplateRows: `repeat(${topology.rows}, 1fr)`,
        }}
      >
        {rowIndices.map((r, visualRowIdx) =>
          colIndices.map((c, visualColIdx) => {
            const sq = `${topology.fileLabels[c]}${topology.rankLabels[r]}`;
            const piece = board[r]?.[c] ?? null;
            const isLight = (r + c) % 2 === 0;
            const isSelected = selectedSq === sq;
            const isLastMove = lastMove?.from === sq || lastMove?.to === sq;
            const isCheck = inCheckSeat && piece?.type === 'k' && piece.ownerSeat === inCheckSeat;
            const isLegalTarget = legalTargets.has(sq);

            const classes = [
              'chess-square',
              isLight ? 'light' : 'dark',
              isLastMove ? 'last-move' : '',
              isSelected ? 'selected' : '',
              isCheck ? 'in-check' : '',
            ]
              .filter(Boolean)
              .join(' ');

            return (
              <div
                key={sq}
                className={classes}
                onClick={() => handleSquareClick(sq, piece?.ownerSeat)}
                onDragOver={(e) => {
                  if (canAct && dragFrom) e.preventDefault();
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  if (canAct && dragFrom && dragFrom !== sq) {
                    attemptMove(dragFrom, sq);
                  }
                  setDragFrom(null);
                }}
              >
                {visualColIdx === 0 && (
                  <span className="coord-rank">{topology.rankLabels[r]}</span>
                )}
                {visualRowIdx === topology.rows - 1 && (
                  <span className="coord-file">{topology.fileLabels[c]}</span>
                )}

                {isLegalTarget && !piece && <div className="legal-dot" />}
                {isLegalTarget && piece && <div className="legal-capture-ring" />}

                {piece && (
                  <div
                    className="piece-wrap"
                    draggable={canAct && piece.ownerSeat === yourSeat}
                    onDragStart={() => {
                      if (!canAct || piece.ownerSeat !== yourSeat) return;
                      setDragFrom(sq);
                      setSelectedSq(sq);
                    }}
                    onDragEnd={() => setDragFrom(null)}
                  >
                    <PieceSvg type={piece.type} seat={piece.ownerSeat} />
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {pendingPromotion && yourSeat && (
        <div className="promo-overlay" onClick={() => setPendingPromotion(null)}>
          <div className="promo-picker" onClick={(e) => e.stopPropagation()}>
            {pendingPromotion.options.map((p) => (
              <button
                key={p}
                className="promo-option"
                onClick={() => {
                  onMove(pendingPromotion.from, pendingPromotion.to, p);
                  setPendingPromotion(null);
                  setSelectedSq(null);
                }}
              >
                <PieceSvg type={p} seat={yourSeat} />
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
