"use client";

// The concept map on the report: one node per idea, coloured by mastery.

import "@xyflow/react/dist/style.css";
import { Background, Handle, Position, ReactFlow, type Edge, type Node, type NodeProps } from "@xyflow/react";
import type { ConceptReport } from "@/shared/contract";
import { STATUS_STYLE } from "./status";

type ConceptNode = Node<{ concept: ConceptReport }, "concept">;

function ConceptNodeView({ data }: NodeProps<ConceptNode>) {
  const c = data.concept;
  const s = STATUS_STYLE[c.status];
  return (
    <div
      className={`w-44 cursor-pointer rounded-2xl border-2 px-3 py-2 text-center shadow-[0_6px_16px_-10px_rgb(30_63_43/0.45)] ${s.node}`}
    >
      <Handle type="target" position={Position.Left} className="!opacity-0" />
      <p className="text-sm leading-tight font-semibold">{c.name}</p>
      <p className="mt-1 text-xs">
        {s.icon} {Math.round(c.mastery * 100)}% {s.label}
      </p>
      <Handle type="source" position={Position.Right} className="!opacity-0" />
    </div>
  );
}

const nodeTypes = { concept: ConceptNodeView };

/** Clicking a node scrolls to that idea's details. */
export default function ConceptMap({
  concepts,
  onSelect,
}: {
  concepts: ConceptReport[];
  onSelect: (conceptId: string) => void;
}) {
  // Zig-zag layout keeps a long concept list readable without a layout library.
  const nodes: ConceptNode[] = concepts.map((c, i) => ({
    id: c.conceptId,
    type: "concept",
    position: { x: i * 220, y: i % 2 === 0 ? 0 : 90 },
    data: { concept: c },
    draggable: false,
  }));
  const edges: Edge[] = concepts.slice(1).map((c, i) => ({
    id: `${concepts[i].conceptId}->${c.conceptId}`,
    source: concepts[i].conceptId,
    target: c.conceptId,
    animated: false,
    style: { stroke: "#8fae96", strokeWidth: 2 },
  }));

  return (
    <div
      className="h-64 w-full overflow-hidden rounded-3xl border border-rule"
      role="img"
      aria-label="Concept map. The same information is listed below."
    >
      <ReactFlow
        nodes={nodes}
        edges={edges}
        nodeTypes={nodeTypes}
        onNodeClick={(_, n) => onSelect(n.id)}
        fitView
        fitViewOptions={{ padding: 0.2 }}
        nodesConnectable={false}
        panOnScroll={false}
        zoomOnScroll={false}
        proOptions={{ hideAttribution: true }}
        style={{ background: "var(--color-white)" }}
      >
        {/* React Flow draws these as SVG attributes, so they take literal colours, not CSS variables. */}
        <Background gap={16} color="#d3ddcc" bgColor="#fcfdf9" />
      </ReactFlow>
    </div>
  );
}
