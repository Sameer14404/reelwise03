import React from 'react';
import { interpolate, useCurrentFrame } from 'remotion';
import type { IconName } from '../contracts/icons';
import type { TimelineScene } from '../contracts/timeline';
import { binarySearchSteps, type Visual } from '../contracts/plan';
import { fitFontSize, textSize } from './fit';
import { SceneIcon } from './icons';
import { revealFrame, rise, useEmphasis, useReveal } from './motion';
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

const IconDisc: React.FC<{ name: React.ComponentProps<typeof SceneIcon>['name']; size: number; p: number }> = ({ name, size, p }) => (
  <div
    style={{
      ...rise(p),
      width: size,
      height: size,
      borderRadius: size / 2,
      marginBottom: 56,
      background: theme.tealSoft,
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      flexShrink: 0,
    }}
  >
    <SceneIcon name={name} size={size * 0.54} color={theme.teal} />
  </div>
);

export const TitleScene: React.FC<Props<'title'>> = ({ scene, visual }) => {
  const heading = useReveal(scene, 'heading');
  const sub = useReveal(scene, 'subheading', 10);
  return (
    <div style={{ ...column, textAlign: 'center' }}>
      {visual.icon ? <IconDisc name={visual.icon} size={260} p={heading} /> : null}
      <div style={{ ...rise(heading, 60), fontSize: textSize(scene.largeText, visual.heading, 900, 104, 140), fontWeight: 700, lineHeight: 1.08, color: theme.ink }}>
        {visual.heading}
      </div>
      <div style={{ width: 160 * heading, height: 10, borderRadius: 5, background: theme.teal, margin: '48px 0' }} />
      {visual.subheading ? (
        <div style={{ ...rise(sub), fontSize: textSize(scene.largeText, visual.subheading, 900, 50, 68), fontWeight: 500, lineHeight: 1.3, color: theme.muted }}>
          {visual.subheading}
        </div>
      ) : null}
    </div>
  );
};

export const BigStatScene: React.FC<Props<'bigStat'>> = ({ scene, visual }) => {
  const value = useReveal(scene, 'value');
  const label = useReveal(scene, 'label', 12);
  const decimals = Number.isInteger(visual.value) ? 0 : 1;
  const icon = useReveal(scene, '__icon__');
  const format = (n: number) =>
    `${visual.prefix ?? ''}${n.toLocaleString('en-IN', { minimumFractionDigits: decimals, maximumFractionDigits: decimals })}${visual.suffix ?? ''}`;
  // Sized for the final number, so it does not change while counting up.
  const fontSize = fitFontSize(format(visual.value), 900, 260);
  return (
    <div style={{ ...column, textAlign: 'center' }}>
      {visual.icon ? <IconDisc name={visual.icon} size={220} p={icon} /> : null}
      <div style={{ ...rise(value), fontSize, whiteSpace: 'nowrap', fontWeight: 700, color: theme.teal, lineHeight: 1 }}>
        {format(visual.value * value)}
      </div>
      <div style={{ ...rise(label), marginTop: 40, fontSize: textSize(scene.largeText, visual.label, 900, 58, 76), fontWeight: 500, lineHeight: 1.25, color: theme.ink }}>
        {visual.label}
      </div>
    </div>
  );
};

/** All labels of the same kind in a scene. */
const labels = ({ visual: v }: TimelineScene): string[] =>
  v.component === 'flow' || v.component === 'cycle' ? v.steps.map((s) => s.label)
  : v.component === 'list' ? v.items.map((i) => i.label)
  : v.component === 'comparison' ? [v.left.heading, v.right.heading]
  : [];

const FlowStep: React.FC<{ scene: TimelineScene; id: string; label: string; icon?: IconName; index: number }> = ({
  scene,
  id,
  label,
  icon,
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
          {icon ? <SceneIcon name={icon} size={46} color={theme.card} /> : index + 1}
        </div>
        <div style={{ fontSize: textSize(scene.largeText, labels(scene), 572, 56, 70), fontWeight: 700, color: theme.ink }}>{label}</div>
      </div>
    </div>
  );
};

export const FlowScene: React.FC<Props<'flow'>> = ({ scene, visual }) => (
  <div style={column}>
    {visual.steps.map((s, i) => (
      <FlowStep key={s.id} scene={scene} id={s.id} label={s.label} icon={s.icon} index={i} />
    ))}
  </div>
);

const RING = { cx: 450, cy: 470, r: 310, node: 90 };
const onRing = (deg: number) => {
  const a = (deg * Math.PI) / 180;
  return { x: RING.cx + RING.r * Math.cos(a), y: RING.cy + RING.r * Math.sin(a) };
};

/** Arrow along the ring from one node to the next. It is drawn as `p` goes from 0 to 1. */
const CycleArrow: React.FC<{ from: number; to: number; p: number }> = ({ from, to, p }) => {
  // Labels sit under the nodes, so arrows passing below a side node keep further away.
  const a0 = (from * Math.PI) / 180;
  const a1 = (to * Math.PI) / 180;
  const start = from + (Math.cos(a0) > 0.3 && Math.sin(a0) < 0.7 ? 33 : 22);
  const end = to - (Math.cos(a1) < -0.3 && Math.sin(a1) < 0.7 ? 35 : 22);
  const now = start + (end - start) * p;
  if (p < 0.02) return null;
  const a = onRing(start);
  const b = onRing(now);
  return (
    <g fill="none" stroke={theme.teal} strokeWidth={7} strokeLinecap="round" strokeLinejoin="round">
      <path d={`M${a.x} ${a.y} A${RING.r} ${RING.r} 0 0 1 ${b.x} ${b.y}`} />
      <path d="M-18 -15 L0 0 L-18 15" transform={`translate(${b.x} ${b.y}) rotate(${now + 90})`} />
    </g>
  );
};

const CycleNode: React.FC<{ scene: TimelineScene; step: { id: string; label: string; icon: IconName }; deg: number; index: number }> = ({
  scene,
  step,
  deg,
  index,
}) => {
  const p = useReveal(scene, step.id, index * 10);
  const emphasis = useEmphasis(scene, step.id);
  const { x, y } = onRing(deg);
  return (
    <div
      style={{
        position: 'absolute',
        left: x - 150,
        top: y - RING.node,
        width: 300,
        opacity: p,
        transform: `scale(${0.8 + 0.2 * p + emphasis * 0.08})`,
        transformOrigin: `150px ${RING.node}px`,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
      }}
    >
      <div
        style={{
          width: RING.node * 2,
          height: RING.node * 2,
          borderRadius: RING.node,
          background: emphasis > 0.01 ? theme.tealSoft : theme.card,
          border: `6px solid ${theme.teal}`,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <SceneIcon name={step.icon} size={96} color={theme.teal} />
      </div>
      <div style={{ marginTop: 8, fontSize: textSize(scene.largeText, labels(scene), 330, 40, 54), fontWeight: 700, color: theme.ink, whiteSpace: 'nowrap' }}>{step.label}</div>
    </div>
  );
};

export const CycleScene: React.FC<Props<'cycle'>> = ({ scene, visual }) => {
  const frame = useCurrentFrame();
  const n = visual.steps.length;
  const degree = (i: number) => -90 + (i * 360) / n;
  const shownAt = visual.steps.map((s, i) => revealFrame(scene, s.id, i * 10));
  const clamp = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const;
  return (
    <div style={{ position: 'relative', width: 900, height: 980 }}>
      <svg width={900} height={980} style={{ position: 'absolute', overflow: 'visible' }}>
        {visual.steps.map((s, i) => {
          // The arrow into a step draws with that step; the one that closes the loop comes last.
          const at = i + 1 < n ? shownAt[i + 1]! : Math.max(...shownAt) + 24;
          return <CycleArrow key={s.id} from={degree(i)} to={degree(i + 1)} p={interpolate(frame, [at, at + 16], [0, 1], clamp)} />;
        })}
      </svg>
      {visual.steps.map((s, i) => (
        <CycleNode key={s.id} scene={scene} step={s} deg={degree(i)} index={i} />
      ))}
      {visual.center ? (
        <div
          style={{
            position: 'absolute',
            left: RING.cx - 130,
            top: RING.cy - 50,
            width: 260,
            height: 100,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            textAlign: 'center',
            fontSize: 42,
            fontWeight: 700,
            lineHeight: 1.15,
            color: theme.muted,
          }}
        >
          {visual.center}
        </div>
      ) : null}
    </div>
  );
};

export const SearchScene: React.FC<Props<'search'>> = ({ scene, visual }) => {
  const frame = useCurrentFrame();
  const enter = useReveal(scene, '__enter__');
  const steps = binarySearchSteps(visual.values, visual.target);
  const reached = (id: string) => frame >= revealFrame(scene, id, Number.MAX_SAFE_INTEGER);

  let lo = 0;
  let hi = visual.values.length - 1;
  let checking = -1;
  let found = false;
  let message = `Numbers in order. Find ${visual.target}.`;
  steps.forEach((s, i) => {
    const value = visual.values[s.mid]!;
    if (reached(`check-${i + 1}`)) {
      checking = s.mid;
      message = `Check the middle: ${value}`;
    }
    if (s.outcome === 'found') {
      if (reached('found')) {
        found = true;
        message = `Found ${visual.target} in ${steps.length} ${steps.length === 1 ? 'check' : 'checks'}`;
      }
    } else if (reached(`discard-${i + 1}`)) {
      if (s.outcome === 'right') lo = s.mid + 1;
      else hi = s.mid - 1;
      message = `${value} is too ${s.outcome === 'right' ? 'small' : 'big'}. Drop that half.`;
    }
  });

  const gap = 12;
  const size = Math.min(150, (900 - gap * (visual.values.length - 1)) / visual.values.length);
  return (
    <div style={{ ...column, ...rise(enter) }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 24, marginBottom: 110 }}>
        <SceneIcon name="search" size={92} color={theme.teal} />
        <span style={{ fontSize: 120, fontWeight: 700, color: theme.ink }}>{visual.target}</span>
      </div>
      <div style={{ display: 'flex', gap }}>
        {visual.values.map((v, i) => {
          const dropped = i < lo || i > hi;
          const active = i === checking && !dropped;
          const hit = active && found;
          return (
            <div key={v} style={{ width: size, display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
              <div
                style={{
                  width: size,
                  height: 140,
                  borderRadius: 20,
                  border: `5px solid ${dropped ? theme.line : active && !hit ? theme.coral : theme.teal}`,
                  background: hit ? theme.teal : dropped ? 'transparent' : theme.card,
                  color: hit ? theme.card : dropped ? theme.muted : theme.ink,
                  opacity: dropped ? 0.4 : 1,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: Math.min(56, size * 0.48),
                  fontWeight: 700,
                }}
              >
                {v}
              </div>
              <div style={{ height: 64, marginTop: 10 }}>
                {active ? <SceneIcon name={hit ? 'check' : 'arrow-up'} size={60} color={hit ? theme.teal : theme.coral} /> : null}
              </div>
            </div>
          );
        })}
      </div>
      <div style={{ marginTop: 60, fontSize: textSize(scene.largeText, message, 900, 54, 66), fontWeight: 700, color: found ? theme.teal : theme.ink, textAlign: 'center' }}>
        {message}
      </div>
    </div>
  );
};

const ComparisonCard: React.FC<{ scene: TimelineScene; side: 'left' | 'right'; heading: string; points: string[]; icon?: IconName }> = ({
  scene,
  side,
  icon,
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
      {icon ? (
        <div style={{ marginBottom: 28 }}>
          <SceneIcon name={icon} size={120} color={color} />
        </div>
      ) : null}
      <div style={{ fontSize: textSize(scene.largeText, labels(scene), 340, 50, 64), fontWeight: 700, color, lineHeight: 1.15, marginBottom: 36 }}>{heading}</div>
      {points.map((pt) => (
        <div key={pt} style={{ fontSize: scene.largeText && points.join('').length <= 50 ? 52 : 42, color: theme.ink, lineHeight: 1.3, marginBottom: 26, display: 'flex', gap: 16 }}>
          <span style={{ color, fontWeight: 700 }}>•</span>
          <span>{pt}</span>
        </div>
      ))}
    </div>
  );
};

export const ComparisonScene: React.FC<Props<'comparison'>> = ({ scene, visual }) => (
  <div style={column}>
    {/* Both cards take the height of the taller one. */}
    <div style={{ display: 'flex', gap: 40, alignItems: 'stretch' }}>
      <ComparisonCard scene={scene} side="left" icon={visual.left.icon} heading={visual.left.heading} points={visual.left.points} />
      <ComparisonCard scene={scene} side="right" icon={visual.right.icon} heading={visual.right.heading} points={visual.right.points} />
    </div>
  </div>
);

const ListItem: React.FC<{ scene: TimelineScene; id: string; label: string; icon?: IconName; index: number }> = ({
  scene,
  id,
  label,
  icon,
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
      <SceneIcon name={icon ?? 'check'} size={64} color={theme.teal} />
      <div style={{ fontSize: textSize(scene.largeText, labels(scene), 654, 52, 66), fontWeight: 500, color: theme.ink }}>{label}</div>
    </div>
  );
};

export const ListScene: React.FC<Props<'list'>> = ({ scene, visual }) => {
  const heading = useReveal(scene, 'heading');
  return (
    <div style={column}>
      <div style={{ ...rise(heading), fontSize: textSize(scene.largeText, visual.heading, 900, 72, 92), fontWeight: 700, color: theme.ink, marginBottom: 56, textAlign: 'center' }}>
        {visual.heading}
      </div>
      {visual.items.map((item, i) => (
        <ListItem key={item.id} scene={scene} id={item.id} label={item.label} icon={item.icon} index={i} />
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
          fontSize: scene.largeText && visual.text.length <= 55 ? 92 : 74,
          fontWeight: 700,
          lineHeight: 1.2,
          textAlign: 'center',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: 40,
        }}
      >
        {visual.icon ? <SceneIcon name={visual.icon} size={150} color={theme.card} /> : null}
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
    case 'cycle':
      return <CycleScene scene={scene} visual={v} />;
    case 'search':
      return <SearchScene scene={scene} visual={v} />;
    case 'comparison':
      return <ComparisonScene scene={scene} visual={v} />;
    case 'list':
      return <ListScene scene={scene} visual={v} />;
    case 'takeaway':
      return <TakeawayScene scene={scene} visual={v} />;
  }
};
