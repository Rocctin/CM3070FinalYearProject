### Windows (PowerShell or CMD):
```bash
cd backend
run-tests.bat all
```

### Mac/Linux:
```bash
cd backend
chmod +x run-tests.sh
./run-tests.sh all
```

### Using npm directly:
```bash
cd backend
npm test              # Run all tests
npm run test:api      # API integration tests only
npm run test:auth     # Authorization tests only
npm run test:coverage # With coverage report
```

1. **Reinstall dependencies:**
   ```bash
   rm -rf node_modules package-lock.json
   npm install
   npm test
   ```

2. **Check environment:**
   ```bash
   # Should output test values from jest.setup.js
   npm test -- --verbose
   ```