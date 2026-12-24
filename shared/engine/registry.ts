import type { RulesetDefinition, RulesetConfig, RulesetInstance } from './types.js';
import { standardChessRuleset } from './standardChess.js';

class RulesetRegistry {
  private rulesets = new Map<string, RulesetDefinition>();

  register(ruleset: RulesetDefinition): void {
    this.rulesets.set(ruleset.id, ruleset);
  }

  get(id: string): RulesetDefinition | undefined {
    return this.rulesets.get(id);
  }

  list(): RulesetDefinition[] {
    return Array.from(this.rulesets.values());
  }

  createInstance(id: string, config?: RulesetConfig): RulesetInstance {
    const def = this.rulesets.get(id);
    if (!def) {
      throw new Error(`Unknown ruleset: ${id}`);
    }
    return def.createInstance(config);
  }
}

export const rulesetRegistry = new RulesetRegistry();
rulesetRegistry.register(standardChessRuleset);
