import puppeteer, { Browser as PuppeteerBrowser, Page } from 'puppeteer';

export interface PageInfo {
  id: string;
  title: string;
  url: string;
  webSocketDebuggerUrl: string;
}

export class Browser {
  private cdpEndpoint: string;
  private browser: PuppeteerBrowser | null = null;
  private currentPage: Page | null = null;
  private pages: PageInfo[] = [];

  constructor(cdpEndpoint: string = 'http://localhost:9222') {
    this.cdpEndpoint = cdpEndpoint;
  }

  async initialize(): Promise<void> {
    const response = await fetch(`${this.cdpEndpoint}/json`);
    this.pages = await response.json() as PageInfo[];
    
    if (this.pages.length === 0) {
      throw new Error('No pages available. Please open a page in Oculus Browser first.');
    }

    const versionResponse = await fetch(`${this.cdpEndpoint}/json/version`);
    const version = await versionResponse.json() as any;
    
    if (!version.webSocketDebuggerUrl) {
      throw new Error('Browser WebSocket endpoint not available');
    }

    this.browser = await puppeteer.connect({
      browserWSEndpoint: version.webSocketDebuggerUrl,
      defaultViewport: null
    });
  }

  async createNewPage(url?: string): Promise<void> {
    if (!this.browser) {
      await this.initialize();
    }
    
    if (this.browser) {
      const page = await this.browser.newPage();
      if (url) {
        await page.goto(url, { waitUntil: 'networkidle0', timeout: 30000 });
      }
      this.currentPage = page;
      
      const response = await fetch(`${this.cdpEndpoint}/json`);
      this.pages = await response.json() as PageInfo[];
    }
  }

  async connectToPage(pageIndex: number = 0): Promise<void> {
    if (!this.browser) {
      await this.initialize();
    }

    if (!this.browser) {
      throw new Error('Browser not initialized');
    }

    const browserPages = await this.browser.pages();
    
    if (pageIndex >= browserPages.length) {
      throw new Error(`Page index ${pageIndex} out of range. Available pages: ${browserPages.length}`);
    }

    this.currentPage = browserPages[pageIndex];
  }

  async navigate(url: string): Promise<void> {
    if (!this.currentPage) {
      throw new Error('No page connected');
    }

    await this.currentPage.goto(url, { waitUntil: 'networkidle0', timeout: 30000 });
  }

  async waitForLoad(timeout: number = 30000): Promise<void> {
    if (!this.currentPage) {
      throw new Error('No page connected');
    }

    try {
      await this.currentPage.waitForNavigation({ waitUntil: 'load', timeout });
    } catch (e) {
      await new Promise(resolve => setTimeout(resolve, 1000));
    }
  }

  async evaluate(expression: string): Promise<any> {
    if (!this.currentPage) {
      throw new Error('No page connected');
    }

    return await this.currentPage.evaluate(expression);
  }

  async getTitle(): Promise<string> {
    if (!this.currentPage) {
      throw new Error('No page connected');
    }
    return await this.currentPage.title();
  }

  async getURL(): Promise<string> {
    if (!this.currentPage) {
      throw new Error('No page connected');
    }
    return this.currentPage.url();
  }

  async screenshot(options: { format?: 'png' | 'jpeg'; quality?: number } = {}): Promise<Buffer> {
    if (!this.currentPage) {
      throw new Error('No page connected');
    }

    const screenshot = await this.currentPage.screenshot({
      type: options.format || 'png',
      quality: options.quality,
      fullPage: true
    });

    return Buffer.from(screenshot as Buffer);
  }

  async getContent(): Promise<string> {
    if (!this.currentPage) {
      throw new Error('No page connected');
    }

    return await this.currentPage.content();
  }

  async getConsoleMessages(): Promise<any[]> {
    if (!this.currentPage) {
      throw new Error('No page connected');
    }

    const messages: any[] = [];
    this.currentPage.on('console', (msg) => {
      messages.push({
        level: msg.type(),
        text: msg.text(),
        url: msg.location().url,
        line: msg.location().lineNumber,
        column: msg.location().columnNumber
      });
    });

    await new Promise(resolve => setTimeout(resolve, 100));
    return messages;
  }

  async uploadFile(selector: string, filePath: string): Promise<void> {
    if (!this.currentPage) {
      throw new Error('No page connected');
    }

    await this.waitForSelector(selector);
    const input = await this.currentPage.$(selector);
    if (!input) {
      throw new Error(`Element not found: ${selector}`);
    }

    await input.uploadFile(filePath);
  }

  async handleDialog(accept: boolean, promptText?: string): Promise<void> {
    if (!this.currentPage) {
      throw new Error('No page connected');
    }

    this.currentPage.on('dialog', async (dialog) => {
      if (accept) {
        if (promptText && dialog.type() === 'prompt') {
          await dialog.accept(promptText);
        } else {
          await dialog.accept();
        }
      } else {
        await dialog.dismiss();
      }
    });
  }

  async getNetworkRequests(): Promise<any[]> {
    if (!this.currentPage) {
      throw new Error('No page connected');
    }

    const requests: any[] = [];
    this.currentPage.on('request', (request) => {
      requests.push({
        url: request.url(),
        method: request.method(),
        headers: request.headers(),
        postData: request.postData()
      });
    });

    await new Promise(resolve => setTimeout(resolve, 100));
    return requests;
  }

  async resize(width: number, height: number): Promise<void> {
    return this.setViewportSize(width, height);
  }

  async getSnapshot(): Promise<any> {
    return this.getAccessibilityTree();
  }

  async click(selector: string): Promise<void> {
    if (!this.currentPage) {
      throw new Error('No page connected');
    }

    await this.currentPage.waitForSelector(selector, { timeout: 30000 });
    await this.currentPage.click(selector);
  }

  async type(selector: string, text: string): Promise<void> {
    if (!this.currentPage) {
      throw new Error('No page connected');
    }

    await this.currentPage.waitForSelector(selector, { timeout: 30000 });
    await this.currentPage.type(selector, text);
  }

  async waitForSelector(selector: string, timeout: number = 30000): Promise<void> {
    if (!this.currentPage) {
      throw new Error('No page connected');
    }

    await this.currentPage.waitForSelector(selector, { timeout });
  }

  getPages(): PageInfo[] {
    return this.pages;
  }

  getCurrentPageInfo(): PageInfo | null {
    if (!this.currentPage) {
      return null;
    }

    const page = this.pages.find(p => p.url === this.currentPage!.url());
    return page || null;
  }

  async goBack(): Promise<void> {
    if (!this.currentPage) {
      throw new Error('No page connected');
    }
    await this.currentPage.goBack({ waitUntil: 'networkidle0', timeout: 30000 });
  }

  async goForward(): Promise<void> {
    if (!this.currentPage) {
      throw new Error('No page connected');
    }
    await this.currentPage.goForward({ waitUntil: 'networkidle0', timeout: 30000 });
  }

  async reload(): Promise<void> {
    if (!this.currentPage) {
      throw new Error('No page connected');
    }
    await this.currentPage.reload({ waitUntil: 'networkidle0', timeout: 30000 });
  }

  async waitForNavigation(timeout: number = 30000): Promise<void> {
    if (!this.currentPage) {
      throw new Error('No page connected');
    }

    await this.currentPage.waitForNavigation({ timeout, waitUntil: 'networkidle0' });
  }

  async waitForURL(urlPattern: string | RegExp, timeout: number = 30000): Promise<void> {
    if (!this.currentPage) {
      throw new Error('No page connected');
    }

    const pattern = typeof urlPattern === 'string' ? new RegExp(urlPattern) : urlPattern;
    const startTime = Date.now();
    
    while (Date.now() - startTime < timeout) {
      const currentUrl = this.currentPage.url();
      if (pattern.test(currentUrl)) {
        return;
      }
      await new Promise(resolve => setTimeout(resolve, 100));
    }
    
    throw new Error(`URL pattern not matched: ${urlPattern} (timeout: ${timeout}ms)`);
  }

  async fill(selector: string, value: string): Promise<void> {
    if (!this.currentPage) {
      throw new Error('No page connected');
    }

    await this.waitForSelector(selector);
    await this.currentPage.$eval(selector, (el: any, val: string) => {
      el.value = val;
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
    }, value);
  }

  async selectOption(selector: string, value: string | string[]): Promise<void> {
    if (!this.currentPage) {
      throw new Error('No page connected');
    }

    await this.waitForSelector(selector);
    const values = Array.isArray(value) ? value : [value];
    await this.currentPage.select(selector, ...values);
  }

  async check(selector: string): Promise<void> {
    if (!this.currentPage) {
      throw new Error('No page connected');
    }

    await this.waitForSelector(selector);
    await this.currentPage.$eval(selector, (el: any) => {
      if (el.type !== 'checkbox' && el.type !== 'radio') {
        throw new Error('Element is not a checkbox or radio');
      }
      el.checked = true;
      el.dispatchEvent(new Event('change', { bubbles: true }));
    });
  }

  async uncheck(selector: string): Promise<void> {
    if (!this.currentPage) {
      throw new Error('No page connected');
    }

    await this.waitForSelector(selector);
    await this.currentPage.$eval(selector, (el: any) => {
      if (el.type !== 'checkbox') {
        throw new Error('Element is not a checkbox');
      }
      el.checked = false;
      el.dispatchEvent(new Event('change', { bubbles: true }));
    });
  }

  async hover(selector: string): Promise<void> {
    if (!this.currentPage) {
      throw new Error('No page connected');
    }

    await this.currentPage.waitForSelector(selector, { timeout: 30000 });
    await this.currentPage.hover(selector);
  }

  async doubleClick(selector: string): Promise<void> {
    if (!this.currentPage) {
      throw new Error('No page connected');
    }

    await this.currentPage.waitForSelector(selector, { timeout: 30000 });
    await this.currentPage.click(selector, { clickCount: 2 });
  }

  async rightClick(selector: string): Promise<void> {
    if (!this.currentPage) {
      throw new Error('No page connected');
    }

    await this.currentPage.waitForSelector(selector, { timeout: 30000 });
    await this.currentPage.click(selector, { button: 'right' });
  }

  async pressKey(key: string): Promise<void> {
    if (!this.currentPage) {
      throw new Error('No page connected');
    }

    await this.currentPage.keyboard.press(key as any);
  }

  async dragAndDrop(sourceSelector: string, targetSelector: string): Promise<void> {
    if (!this.currentPage) {
      throw new Error('No page connected');
    }

    await this.currentPage.waitForSelector(sourceSelector, { timeout: 30000 });
    await this.currentPage.waitForSelector(targetSelector, { timeout: 30000 });

    const source = await this.currentPage.$(sourceSelector);
    const target = await this.currentPage.$(targetSelector);

    if (!source || !target) {
      throw new Error('Source or target element not found');
    }

    const sourceBox = await source.boundingBox();
    const targetBox = await target.boundingBox();

    if (!sourceBox || !targetBox) {
      throw new Error('Could not get bounding boxes for elements');
    }

    await this.currentPage.mouse.move(sourceBox.x + sourceBox.width / 2, sourceBox.y + sourceBox.height / 2);
    await this.currentPage.mouse.down();
    await this.currentPage.mouse.move(targetBox.x + targetBox.width / 2, targetBox.y + targetBox.height / 2);
    await this.currentPage.mouse.up();
  }

  async querySelector(selector: string): Promise<any> {
    if (!this.currentPage) {
      throw new Error('No page connected');
    }

    const element = await this.currentPage.$(selector);
    if (!element) {
      return null;
    }

    return await element.evaluate((el) => ({
      tagName: el.tagName,
      id: el.id,
      className: el.className,
      textContent: el.textContent?.substring(0, 100) || ''
    }));
  }

  async querySelectorAll(selector: string): Promise<any[]> {
    if (!this.currentPage) {
      throw new Error('No page connected');
    }

    const elements = await this.currentPage.$$(selector);
    return await Promise.all(
      elements.map(el =>
        el.evaluate((elem) => ({
          tagName: elem.tagName,
          id: elem.id,
          className: elem.className,
          textContent: elem.textContent?.substring(0, 100) || ''
        }))
      )
    );
  }

  async getText(selector: string): Promise<string> {
    if (!this.currentPage) {
      throw new Error('No page connected');
    }

    const element = await this.currentPage.$(selector);
    if (!element) {
      return '';
    }

    return await element.evaluate(el => el.textContent || '');
  }

  async getAttribute(selector: string, attribute: string): Promise<string | null> {
    if (!this.currentPage) {
      throw new Error('No page connected');
    }

    const element = await this.currentPage.$(selector);
    if (!element) {
      return null;
    }

    return await element.evaluate((el, attr) => el.getAttribute(attr), attribute);
  }

  async getInnerHTML(selector: string): Promise<string> {
    if (!this.currentPage) {
      throw new Error('No page connected');
    }

    const element = await this.currentPage.$(selector);
    if (!element) {
      return '';
    }

    return await element.evaluate(el => el.innerHTML);
  }

  async getOuterHTML(selector: string): Promise<string> {
    if (!this.currentPage) {
      throw new Error('No page connected');
    }

    const element = await this.currentPage.$(selector);
    if (!element) {
      return '';
    }

    return await element.evaluate(el => el.outerHTML);
  }

  async waitForTimeout(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  async waitForCondition(
    conditionFn: () => Promise<boolean>,
    timeout: number = 5000,
    pollInterval: number = 100
  ): Promise<void> {
    const startTime = Date.now();

    while (Date.now() - startTime < timeout) {
      try {
        if (await conditionFn()) {
          return;
        }
      } catch (e) {
      }
      await new Promise(resolve => setTimeout(resolve, pollInterval));
    }

    throw new Error(`Condition not met within ${timeout}ms`);
  }

  async waitForTextContent(selector: string, expectedText: string, timeout: number = 5000): Promise<void> {
    await this.waitForCondition(async () => {
      const text = await this.getText(selector);
      return text.includes(expectedText);
    }, timeout);
  }

  async waitForResponse(urlPattern: string | RegExp, timeout: number = 30000): Promise<any> {
    if (!this.currentPage) {
      throw new Error('No page connected');
    }

    const pattern = typeof urlPattern === 'string' ? new RegExp(urlPattern) : urlPattern;
    
    return new Promise((resolve, reject) => {
      const timeoutId = setTimeout(() => {
        this.currentPage!.off('response', handler);
        reject(new Error('Response timeout'));
      }, timeout);

      const handler = (response: any) => {
        if (pattern.test(response.url())) {
          clearTimeout(timeoutId);
          this.currentPage!.off('response', handler);
          resolve({
            url: response.url(),
            status: response.status(),
            headers: response.headers()
          });
        }
      };

      this.currentPage!.on('response', handler);
    });
  }

  async getNetworkLogs(): Promise<any[]> {
    if (!this.currentPage) {
      throw new Error('No page connected');
    }

    const requests: any[] = [];
    this.currentPage.on('request', (request) => {
      requests.push({
        url: request.url(),
        method: request.method(),
        headers: request.headers()
      });
    });

    await new Promise(resolve => setTimeout(resolve, 100));
    return requests;
  }

  async setViewportSize(width: number, height: number): Promise<void> {
    if (!this.currentPage) {
      throw new Error('No page connected');
    }

    await this.currentPage.setViewport({ width, height });
  }

  async setGeolocation(latitude: number, longitude: number): Promise<void> {
    if (!this.currentPage) {
      throw new Error('No page connected');
    }

    const context = this.currentPage.browserContext();
    await context.overridePermissions(this.currentPage.url(), ['geolocation']);
    await this.currentPage.setGeolocation({ latitude, longitude });
  }

  async setPermissions(origin: string, permissions: string[]): Promise<void> {
    if (!this.currentPage) {
      throw new Error('No page connected');
    }

    const context = this.currentPage.browserContext();
    await context.overridePermissions(origin, permissions as any);
  }

  async addInitScript(script: string): Promise<void> {
    if (!this.currentPage) {
      throw new Error('No page connected');
    }

    await this.currentPage.evaluateOnNewDocument(script);
  }

  async getAccessibilityTree(): Promise<any> {
    if (!this.currentPage) {
      throw new Error('No page connected');
    }

    try {
      const client = await this.currentPage.target().createCDPSession();
      const axTree = await client.send('Accessibility.getFullAXTree');
      return axTree;
    } catch (e) {
      const snapshot = await this.currentPage.accessibility.snapshot();
      return snapshot;
    }
  }

  async fillForm(fields: Record<string, string>): Promise<void> {
    if (!this.currentPage) {
      throw new Error('No page connected');
    }

    for (const [selector, value] of Object.entries(fields)) {
      await this.fill(selector, value);
    }
  }

  async disconnect(): Promise<void> {
    if (this.browser) {
      await this.browser.disconnect();
      this.browser = null;
      this.currentPage = null;
    }
  }
}
