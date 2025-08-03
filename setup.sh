#!/bin/bash
# PASSer-Mol* Setup Script

echo "Setting up PASSer-Mol* environment..."

# Setup Python backend
echo "Installing Python dependencies..."
cd api
pip install -r requirements.txt
cd ..

# Setup React frontend
echo "Installing Node.js dependencies..."
cd frontend
npm install
cd ..

echo "Setup complete!"
echo ""
echo "To start the application:"
echo "1. Backend: cd api && python gateway.py"
echo "2. Frontend: cd frontend && npm start"
echo ""
echo "The application will be available at:"
echo "- Frontend: http://localhost:3000"
echo "- Backend API: http://localhost:5000"