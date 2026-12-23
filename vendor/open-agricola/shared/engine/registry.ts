import type { ActionDefinition } from '../contract/types'

export class ActionRegistry {
  private actions = new Map<string, ActionDefinition>()

  /** 本站新增：这一局里换过规则的格子先用新的 */
  dressed?: (actionId: string) => ActionDefinition | undefined

  register(action: ActionDefinition) {
    this.actions.set(action.id, action)
  }

  get(actionId: string) {
    return this.dressed?.(actionId) ?? this.actions.get(actionId)
  }

  getRequired(actionId: string): ActionDefinition {
    const action = this.get(actionId)
    if (!action) throw new Error(`missing action definition: ${actionId}`)
    return action
  }

  values() {
    return this.actions.values()
  }
}
