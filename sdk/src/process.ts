import { run as nshRun, spawn as nshSpawn, type ChildProcess, type CommandOutput, type RunOptions, type SpawnOptions } from 'process'
import { thrownError } from './protocol'

export type { ChildProcess, CommandOutput, RunOptions, SpawnOptions }

export async function runProcess(command: string, args: string[] = [], options: RunOptions = {}): Promise<CommandOutput> {
  try {
    return await nshRun(command, args, options)
  } catch (error) {
    throw thrownError(error)
  }
}

export function spawnProcess(command: string, args: string[] = [], options: SpawnOptions = {}): ChildProcess {
  try {
    return nshSpawn(command, args, options)
  } catch (error) {
    throw thrownError(error)
  }
}
