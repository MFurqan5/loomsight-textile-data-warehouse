-- Create separate Data Warehouse database alongside default loomsight_oltp
CREATE DATABASE loomsight_dw;
GRANT ALL PRIVILEGES ON DATABASE loomsight_oltp TO loomsight;
GRANT ALL PRIVILEGES ON DATABASE loomsight_dw TO loomsight;
