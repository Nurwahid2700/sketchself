import { getVaultConfig } from '@/db/repositories/vaultRepository';
import { unlockDekWithPassword } from '@/crypto/key-derivation';

type LockListener = () => void;

class VaultSessionManager {
  private activeDek: CryptoKey | null = null;
  private lockListeners = new Set<LockListener>();

  isUnlocked(): boolean {
    return this.activeDek !== null;
  }

  getDek(): CryptoKey | null {
    return this.activeDek;
  }

  async verifyAndUnlock(password: string): Promise<boolean> {
    const config = await getVaultConfig();
    if (!config) {
      return false;
    }
    const dek = await unlockDekWithPassword(password, config);
    if (!dek) {
      return false;
    }
    this.activeDek = dek;
    return true;
  }

  async verifyPasswordOnly(password: string): Promise<boolean> {
    const config = await getVaultConfig();
    if (!config) {
      return false;
    }
    const dek = await unlockDekWithPassword(password, config);
    return dek !== null;
  }

  lock(): void {
    this.activeDek = null;
    for (const listener of this.lockListeners) {
      listener();
    }
  }

  subscribeLock(listener: LockListener): () => void {
    this.lockListeners.add(listener);
    return () => {
      this.lockListeners.delete(listener);
    };
  }
}

export const vaultSession = new VaultSessionManager();
