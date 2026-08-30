# Setup Virtual Environment
python -m venv venv
if ($LASTEXITCODE -ne 0) { Write-Error "Failed to create virtual environment"; exit 1 }

# Activate it and install dependencies
& .\venv\Scripts\Activate.ps1
pip install django djangorestframework psycopg2 python-dotenv django-cors-headers
if ($LASTEXITCODE -ne 0) { Write-Error "Failed to install dependencies"; exit 1 }

# Initialize Django Project
django-admin startproject backend_core .
# Ignore error if it already exists from a previous run

# Create Database using Python and psycopg2
$pythonScript = @"
import psycopg2
from psycopg2.extensions import ISOLATION_LEVEL_AUTOCOMMIT
try:
    conn = psycopg2.connect(dbname='postgres', user='postgres', password='qwerty123', host='localhost', port='5432')
    conn.set_isolation_level(ISOLATION_LEVEL_AUTOCOMMIT)
    cursor = conn.cursor()
    cursor.execute('CREATE DATABASE sinag_db')
    cursor.close()
    conn.close()
    print('Database sinag_db created successfully.')
except psycopg2.errors.DuplicateDatabase:
    print('Database sinag_db already exists.')
except Exception as e:
    print(f'Error creating database: {e}')
"@

$pythonScript | Out-File -FilePath "create_db.py" -Encoding utf8
python create_db.py

Write-Host "Django setup complete!"
