import { describe, expect, it } from '@jest/globals';
import { AppController } from './app.controller';
import { AppService } from './app.service';

describe('AppController', () => {
  describe('root', () => {
    it('should return "Hello World!"', () => {
      const appController = new AppController(new AppService());
      expect(appController.getHello()).toBe('Hello World!');
    });
  });
});
