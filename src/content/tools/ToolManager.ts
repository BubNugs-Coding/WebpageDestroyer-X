import { createLogger } from '../../shared/logger';
import { ITool, PointerEventPayload, ToolContext } from './ToolTypes';

export class NullTool implements ITool {
  readonly id = 'null';
  readonly name = 'No Tool';
  readonly icon = '';
  readonly cursor = 'default';

  onActivate(): void {}
  onDeactivate(): void {}
  onPointerDown(): void {}
  onPointerMove(): void {}
  onPointerUp(): void {}
  tick(): void {}
  cleanup(): void {}
}

export class ToolManager {
  private readonly logger = createLogger('tool-manager');
  private readonly defaultTool = new NullTool();
  private readonly tools = new Map<string, ITool>();
  private activeTool: ITool;
  private context: ToolContext | null = null;

  constructor() {
    this.tools.set(this.defaultTool.id, this.defaultTool);
    this.activeTool = this.defaultTool;
  }

  registerTool(tool: ITool): void {
    if (tool.id === this.defaultTool.id) {
      this.logger.warn('Attempt to register tool with reserved id "null".');
      return;
    }

    const existing = this.tools.get(tool.id);
    if (existing) {
      this.logger.warn('Tool already registered, overriding.', { id: tool.id });
      try {
        existing.cleanup();
      } catch (error) {
        this.logger.error('Error cleaning up overridden tool.', error);
      }
    }

    this.tools.set(tool.id, tool);
  }

  unregisterTool(toolId: string): void {
    if (!this.tools.has(toolId)) {
      return;
    }

    if (this.activeTool.id === toolId) {
      this.setActiveTool(this.defaultTool.id);
    }

    const tool = this.tools.get(toolId);
    tool?.cleanup();
    this.tools.delete(toolId);
  }

  setContext(context: ToolContext): void {
    this.context = context;
    try {
      void this.activeTool.onActivate(context);
    } catch (error) {
      this.logger.error('Error activating tool with new context.', error);
    }
  }

  hasTool(id: string): boolean {
    return this.tools.has(id);
  }

  getAvailableTools(): ITool[] {
    return Array.from(this.tools.values()).filter((tool) => tool.id !== this.defaultTool.id);
  }

  getTool(id: string): ITool | undefined {
    if (id === this.defaultTool.id) {
      return this.defaultTool;
    }
    return this.tools.get(id);
  }

  getActiveTool(): ITool {
    return this.activeTool;
  }

  setActiveTool(toolId: string): void {
    const nextTool =
      toolId === this.defaultTool.id ? this.defaultTool : this.tools.get(toolId) ?? this.defaultTool;
    const previous = this.activeTool;

    if (previous.id === nextTool.id) {
      return;
    }

    try {
      void previous.onDeactivate();
    } catch (error) {
      this.logger.error('Error during tool deactivation.', error);
    }

    this.activeTool = nextTool;

    if (this.context) {
      try {
        void nextTool.onActivate(this.context);
      } catch (error) {
        this.logger.error('Error during tool activation.', error);
        this.activeTool = this.defaultTool;
      }
    }
  }

  handlePointerDown(event: PointerEventPayload): void {
    try {
      this.activeTool.onPointerDown(event);
    } catch (error) {
      this.logger.error('Tool pointer down handler failed.', error);
    }
  }

  handlePointerMove(event: PointerEventPayload): void {
    try {
      this.activeTool.onPointerMove(event);
    } catch (error) {
      this.logger.error('Tool pointer move handler failed.', error);
    }
  }

  handlePointerUp(event: PointerEventPayload): void {
    try {
      this.activeTool.onPointerUp(event);
    } catch (error) {
      this.logger.error('Tool pointer up handler failed.', error);
    }
  }

  tick(delta: number): void {
    try {
      this.activeTool.tick(delta);
    } catch (error) {
      this.logger.error('Tool tick handler failed.', error);
    }
  }

  cleanup(): void {
    try {
      this.activeTool.cleanup();
    } catch (error) {
      this.logger.error('Active tool cleanup failed.', error);
    }

    for (const tool of this.tools.values()) {
      if (tool.id === this.activeTool.id || tool.id === this.defaultTool.id) {
        continue;
      }
      try {
        tool.cleanup();
      } catch (error) {
        this.logger.error('Tool cleanup failed.', { id: tool.id, error });
      }
    }

    this.tools.clear();
    this.tools.set(this.defaultTool.id, this.defaultTool);
    this.context = null;
    this.activeTool = this.defaultTool;
  }
}

const sharedManager = new ToolManager();

export function getToolManager(): ToolManager {
  return sharedManager;
}

export function registerTool(tool: ITool): void {
  sharedManager.registerTool(tool);
}

