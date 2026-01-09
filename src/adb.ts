import { exec } from "child_process";
import { promisify } from "util";

const execAsync = promisify(exec);

export interface ADBDevice {
  serial: string;
  state: string;
  description?: string;
}

export class ADBManager {
  private adbPath: string = "adb";

  constructor(adbPath?: string) {
    if (adbPath) {
      this.adbPath = adbPath;
    }
  }

  async checkADBAvailable(): Promise<boolean> {
    try {
      const { stdout } = await execAsync(`${this.adbPath} version`);
      return stdout.includes("Android Debug Bridge");
    } catch (error) {
      return false;
    }
  }

  async getVersion(): Promise<string> {
    try {
      const { stdout } = await execAsync(`${this.adbPath} version`);
      return stdout.trim();
    } catch (error: any) {
      throw new Error(`Failed to get ADB version: ${error.message}`);
    }
  }

  async listDevices(): Promise<ADBDevice[]> {
    try {
      const { stdout } = await execAsync(`${this.adbPath} devices -l`);
      const lines = stdout
        .split("\n")
        .filter((line) => line.trim() && !line.startsWith("List"));

      return lines
        .map((line) => {
          const parts = line.trim().split(/\s+/);
          const serial = parts[0];
          const state = parts[1] || "unknown";
          const description = parts.slice(2).join(" ") || undefined;

          return { serial, state, description };
        })
        .filter((device) => device.serial !== "");
    } catch (error: any) {
      throw new Error(`Failed to list ADB devices: ${error.message}`);
    }
  }

  async getConnectedDevices(): Promise<ADBDevice[]> {
    const devices = await this.listDevices();
    return devices.filter((device) => device.state === "device");
  }

  async hasConnectedDevices(): Promise<boolean> {
    const devices = await this.getConnectedDevices();
    return devices.length > 0;
  }

  async forwardPort(
    localPort: number = 9222,
    remoteAbstract: string = "chrome_devtools_remote",
    serial?: string
  ): Promise<void> {
    try {
      const deviceFlag = serial ? `-s ${serial} ` : "";
      try {
        await execAsync(
          `${this.adbPath} ${deviceFlag}forward --remove tcp:${localPort}`
        );
      } catch (e) {}

      await execAsync(
        `${this.adbPath} ${deviceFlag}forward tcp:${localPort} localabstract:${remoteAbstract}`
      );
    } catch (error: any) {
      throw new Error(`Failed to set up port forwarding: ${error.message}`);
    }
  }

  async removePortForwarding(localPort: number = 9222): Promise<void> {
    try {
      await execAsync(`${this.adbPath} forward --remove tcp:${localPort}`);
    } catch (error: any) {
      throw new Error(`Failed to remove port forwarding: ${error.message}`);
    }
  }

  async listPortForwardings(): Promise<string[]> {
    try {
      const { stdout } = await execAsync(`${this.adbPath} forward --list`);
      return stdout.split("\n").filter((line) => line.trim());
    } catch (error: any) {
      throw new Error(`Failed to list port forwardings: ${error.message}`);
    }
  }

  async isPortForwarded(localPort: number = 9222): Promise<boolean> {
    try {
      const forwardings = await this.listPortForwardings();
      return forwardings.some((f) => f.includes(`tcp:${localPort}`));
    } catch (error) {
      return false;
    }
  }

  async ensurePortForwarding(
    localPort: number = 9222,
    remoteAbstract: string = "chrome_devtools_remote"
  ): Promise<boolean> {
    try {
      if (await this.isPortForwarded(localPort)) {
        return true;
      }

      if (!(await this.hasConnectedDevices())) {
        throw new Error("No ADB devices connected");
      }

      await this.forwardPort(localPort, remoteAbstract);
      return true;
    } catch (error: any) {
      throw new Error(`Failed to ensure port forwarding: ${error.message}`);
    }
  }

  async launchOculusBrowser(serial?: string, url?: string): Promise<void> {
    try {
      const deviceFlag = serial ? `-s ${serial} ` : "";
      const targetUrl = url || "about:blank";

      try {
        await execAsync(
          `${this.adbPath} ${deviceFlag}shell am start -n "com.oculus.vrshell/.MainActivity" -d "apk://com.oculus.browser" -e uri "${targetUrl}"`
        );
        return;
      } catch (e) {}

      if (url) {
        try {
          await execAsync(
            `${this.adbPath} ${deviceFlag}shell am start -n com.oculus.browser/.BrowserActivity -a android.intent.action.VIEW -d "${targetUrl}"`
          );
          return;
        } catch (e) {}
      }

      if (url) {
        try {
          await execAsync(
            `${this.adbPath} ${deviceFlag}shell am start -a android.intent.action.VIEW -d "${targetUrl}" -n com.oculus.browser/.OculusBrowserViewIntentHandler`
          );
          return;
        } catch (e) {}
      }

      await execAsync(
        `${this.adbPath} ${deviceFlag}shell monkey -p com.oculus.browser -c android.intent.category.LAUNCHER 1`
      );
    } catch (error: any) {
      throw new Error(`Failed to launch Oculus Browser: ${error.message}`);
    }
  }
}
