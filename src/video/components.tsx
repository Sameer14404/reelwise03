import React from 'react';
import type { TimelineScene } from '../contracts/timeline';
import type { Visual } from '../contracts/plan';
import { rise, useEmphasis, useReveal } from './motion';
import { theme } from './theme';

type Props<C extends Visual['component']> = {
  scene: TimelineScene;
  visual: Extract<Visual, { component: C }>;
};

const column: React.CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  justifyContent: 'center',
  width: '100%',
  height: '100%',
};

export const TitleScene: React.FC<Props<'title'>> = ({ scene, visual }) => {
  const heading = useReveal(scene, 'heading');
  const sub = useReveal(scene, 'subheading', 10);
  return (
    <div style={{ ...column, textAlign: 'center' }}>
      <div style={{ ...rise(heading, 60), fontSize: 104, fontWeight: 700, lineHeight: 1.08, color: theme.ink }}>
        {visual.heading}
      </div>
      <div style={{ width: 160 * heading, height: 10, borderRadius: 5, background: theme.teal, margin: '48px 0' }} />
      {visual.subheading ? (
        <div style={{ ...rise(sub), fontSize: 50, fontWeight: 500, lineHeight: 1.3, color: theme.muted }}>
          {visual.subheading}
        </div>
      ) : null}
    </div>
  );
};

export const BigStatScene: React.FC<Props<'bigStat'>> = ({ scene, visual }) => {
  const value = useReveal(scene, 'value');
  const label = useReveal(scene, 'label', 12);
  const shown = visual.value * value;
  const decimals = Number.isInteger(visual.value) ? 0 : 1;
  return (
    <div style={{ ...column, textAlign: 'center' }}>
      <div style={{ ...rise(value), fontSize: 260, fontWeight: 700, color: theme.teal, lineHeight: 1 }}>
        {visual.prefix ?? ''}
        {shown.toFixed(decimals)}
        {visual.suffix ?? ''}
      </div>
      <div style={{ ...rise(label), marginTop: 40, fontSize: 58, fontWeight: 500, lineHeight: 1.25, color: theme.ink }}>
        {visual.label}
      </div>
    </div>
  );
};

const FlowStep: React.FC<{ scene: TimelineScene; id: string; label: string; index: number }> = ({
  scene,
  id,
  label,
  index,
}) => {
  const p = useReveal(scene, id, index * 10);
  const emphasis = useEmphasis(scene, id);
  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
      {/* The arrow into this step appears together with the step, never before it. */}
      {index === 0 ? null : (
        <svg width="40" height="70" viewBox="0 0 40 70" style={{ opacity: p }}>
          <line x1="20" y1="6" x2="20" y2="54" stroke={theme.teal} strokeWidth="5" />
          <path d="M8 46 L20 64 L32 46" fill="none" stroke={theme.teal} strokeWidth="5" />
        </svg>
      )}
      <div
        style={{
          ...rise(p, 30),
          width: 760,
          padding: '34px 40px',
          borderRadius: 28,
          background: emphasis > 0.01 ? theme.tealSoft : theme.card,
          border: `4px solid ${p > 0.5 ? theme.teal : theme.line}`,
          display: 'flex',
          alignItems: 'center',
          gap: 32,
          transform: `${rise(p, 30).transform} scale(${1 + emphasis * 0.05})`,
        }}
      >
        <div
          style={{
            width: 76,
            height: 76,
            borderRadius: 38,
            background: theme.teal,
            color: theme.card,
            fontSize: 40,
            fontWeight: 700,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            flexShrink: 0,
          }}
        >
          {index + 1}
        </div>
        <div style={{ fontSize: 56, fontWeight: 700, color: theme.ink }}>{label}</div>
      </div>
    </div>
  );
};

export const FlowScene: React.FC<Props<'flow'>> = ({ scene, visual }) => (
  <div style={column}>
    {visual.steps.map((s, i) => (
      <FlowStep key={s.id} scene={scene} id={s.id} label={s.label} index={i} />
    ))}
  </div>
);

const ComparisonCard: React.FC<{ scene: TimelineScene; side: 'left' | 'right'; heading: string; points: string[] }> = ({
  scene,
  side,
  heading,
  points,
}) => {
  const p = useReveal(scene, side, side === 'left' ? 0 : 12);
  const emphasis = useEmphasis(scene, side);
  const color = side === 'left' ? theme.teal : theme.coral;
  return (
    <div
      style={{
        ...rise(p),
        width: 430,
        minHeight: 440,
        padding: 40,
        borderRadius: 32,
        background: theme.card,
        border: `5px solid ${color}`,
        transform: `${rise(p).transform} scale(${1 + emphasis * 0.04})`,
      }}
    >
      <div style={{ fontSize: 50, fontWeight: 700, color, lineHeight: 1.15, marginBottom: 36 }}>{heading}</div>
      {points.map((pt) => (
        <div key={pt} style={{ fontSize: 42, color: theme.ink, lineHeight: 1.3, marginBottom: 26, display: 'flex', gap: 16 }}>
          <span style={{ color, fontWeight: 700 }}>•</span>
          <span>{pt}</span>
        </div>
      ))}
    </div>
  );
};

export const ComparisonScene: React.FC<Props<'comparison'>> = ({ scene, visual }) => (
  <div style={{ ...column, flexDirection: 'row', gap: 40, alignItems: 'stretch' }}>
    <div style={{ display: 'flex', alignItems: 'center' }}>
      <ComparisonCard scene={scene} side="left" heading={visual.left.heading} points={visual.left.points} />
    </div>
    <div style={{ display: 'flex', alignItems: 'center' }}>
      <ComparisonCard scene={scene} side="right" heading={visual.right.heading} points={visual.right.points} />
    </div>
  </div>
);

const ListItem: React.FC<{ scene: TimelineScene; id: string; label: string; index: number }> = ({
  scene,
  id,
  label,
  index,
}) => {
  const p = useReveal(scene, id, 12 + index * 10);
  const emphasis = useEmphasis(scene, id);
  return (
    <div
      style={{
        ...rise(p, 30),
        display: 'flex',
        alignItems: 'center',
        gap: 30,
        padding: '30px 36px',
        marginBottom: 28,
        width: 820,
        borderRadius: 24,
        background: emphasis > 0.01 ? theme.tealSoft : theme.card,
      }}
    >
      <svg width="56" height="56" viewBox="0 0 56 56">
        <circle cx="28" cy="28" r="26" fill={theme.teal} />
        <path d="M16 29 L25 38 L41 19" fill="none" stroke={theme.card} strokeWidth="6" strokeLinecap="round" />
      </svg>
      <div style={{ fontSize: 52, fontWeight: 500, color: theme.ink }}>{label}</div>
    </div>
  );
};

export const ListScene: React.FC<Props<'list'>> = ({ scene, visual }) => {
  const heading = useReveal(scene, 'heading');
  return (
    <div style={column}>
      <div style={{ ...rise(heading), fontSize: 72, fontWeight: 700, color: theme.ink, marginBottom: 56, textAlign: 'center' }}>
        {visual.heading}
      </div>
      {visual.items.map((item, i) => (
        <ListItem key={item.id} scene={scene} id={item.id} label={item.label} index={i} />
      ))}
    </div>
  );
};

export const TakeawayScene: React.FC<Props<'takeaway'>> = ({ scene, visual }) => {
  const p = useReveal(scene, 'text');
  return (
    <div style={column}>
      <div
        style={{
          ...rise(p, 50),
          padding: '70px 64px',
          borderRadius: 40,
          background: theme.teal,
          color: theme.card,
          fontSize: 74,
          fontWeight: 700,
          lineHeight: 1.2,
          textAlign: 'center',
        }}
      >
        {visual.text}
      </div>
    </div>
  );
};

export const VisualView: React.FC<{ scene: TimelineScene }> = ({ scene }) => {
  const v = scene.visual;
  switch (v.component) {
    case 'title':
      return <TitleScene scene={scene} visual={v} />;
    case 'bigStat':
      return <BigStatScene scene={scene} visual={v} />;
    case 'flow':
      return <FlowScene scene={scene} visual={v} />;
    case 'comparison':
      return <ComparisonScene scene={scene} visual={v} />;
    case 'list':
      return <ListScene scene={scene} visual={v} />;
    case 'takeaway':
      return <TakeawayScene scene={scene} visual={v} />;
  }
};
