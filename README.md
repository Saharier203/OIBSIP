# Pizza Delivery Full-Stack Application

A full-stack pizza ordering and inventory management application developed as **Level 3, Task 1** of the OASIS INFOBYTE Web Development and Designing Internship.

The application allows customers to browse pizzas, build custom pizzas, place orders, and track their order status. It also provides a separate admin panel for managing orders and inventory.

## Live Demo

- **Frontend:** https://oibsip-liart.vercel.app/
- **Backend API:** https://pizza-delivery-api-6etz.onrender.com
- **GitHub Repository:** https://github.com/Saharier203/OIBSIP

## Technologies Used

**Frontend**
- React.js
- Vite
- Tailwind CSS
- React Router
- Axios

**Backend**
- Node.js
- Express.js
- MongoDB
- Mongoose
- JWT Authentication

**Other Tools and Services**
- Razorpay integration
- Resend email service
- Node-cron
- Vercel
- Render
- MongoDB Atlas

## Main Features

### Customer Features
- User registration with email verification
- JWT-based login and authentication
- Forgot password and email reset flow
- Browse available pizza varieties
- Custom pizza builder with base, sauce, cheese, and vegetable selection
- Order summary before checkout
- Payment integration structure with Razorpay
- View order history and track order status
- Automatic ingredient stock validation

### Admin Features
- Separate admin login and protected access
- Inventory dashboard
- View available ingredient stock
- Manually update inventory details and stock
- Automatic ingredient stock deduction after order placement
- View incoming customer orders
- Update order status
- Low-stock email alert logic

## Order Status Flow

1. Order Received
2. In Kitchen
3. Sent to Delivery

The customer dashboard checks for status updates through periodic API polling.

## Project Structure

```text
WebDev-L3-PizzaDelivery/
│
├── client/
│   ├── src/
│   ├── public/
│   └── package.json
│
├── server/
│   ├── config/
│   ├── controllers/
│   ├── models/
│   ├── routes/
│   ├── middleware/
│   ├── services/
│   ├── jobs/
│   └── package.json
│
└── README.md
```

## Running the Project Locally

### 1. Clone the Repository

```bash
git clone https://github.com/Saharier203/OIBSIP.git
cd OIBSIP/WebDev-L3-PizzaDelivery
```

### 2. Install Backend Dependencies

```bash
cd server
npm install
```

Configure the required environment variables in a local `.env` file using the server configuration as a reference.

### 3. Install Frontend Dependencies

Open another terminal:

```bash
cd client
npm install
```

### 4. Start the Application

Use the development scripts defined in the respective `package.json` files to start the backend and frontend.

## Important Notes

- Razorpay integration is included, but the real Razorpay test checkout could not be verified due to payment service availability restrictions in my region.
- The payment provider abstraction includes a mock provider for development.
- Order status updates use periodic polling.
- Low-stock alert logic is implemented, but production scheduling and email service configuration are not fully completed.

## Internship Information

**Organization:** OASIS INFOBYTE  
**Track:** Web Development and Designing  
**Level:** Level 3  
**Task:** Task 1 - Pizza Delivery Full-Stack Application

