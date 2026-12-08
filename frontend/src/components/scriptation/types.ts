export type ScriptationTool =
  | "select"
  | "text_highlight"
  | "underline"
  | "squiggle"
  | "strikethrough"
  | "sticky"
  | "textbox"
  | "pen"
  | "marker"
  | "arrow"
  | "line"
  | "rect"
  | "ellipse"
  | "stamp"
  | "eraser";

export type StampKind = "CIRCLED" | "VFX" | "MOS" | "RESHOOT" | "OMITTED";

export type PaperAppearance = "day" | "night" | "sepia";
export type PageViewMode = "single" | "spread" | "reader";
export type ThumbnailMode = "floating" | "docked" | "none";
export type ToolbarDock = "top" | "left" | "right";

export interface PagePoint {
  x: number;
  y: number;
}

export interface PageAnnotationObject {
  id: string;
  tool: Exclude<ScriptationTool, "select" | "eraser">;
  color: string;
  width: number;
  opacity: number;
  points: PagePoint[];
  text?: string;
  stamp?: StampKind;
  open?: boolean;
}

export interface LayerDrawingGroup {
  annotationId: number;
  layerId: number;
  objects: PageAnnotationObject[];
}
