import React, { useState, useEffect, createContext, useContext } from 'react';
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from "@/components/ui/dialog";
import { Table, TableHeader, TableRow, TableHead, TableBody, TableCell } from "@/components/ui/table";
import { Card, CardHeader, CardTitle, CardContent, CardDescription } from "@/components/ui/card";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { format } from "date-fns";
import { CalendarIcon, UsersIcon, LayoutDashboardIcon, LogOutIcon, BarChartIcon, DollarSignIcon, PlusIcon, MinusIcon, BotIcon, SunIcon, MoonIcon, Trash2Icon, EditIcon } from 'lucide-react';
import { useForm, Controller } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from "@/components/ui/select";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from 'recharts';
import { initializeApp } from 'firebase/app';
import { getAuth, signInWithEmailAndPassword, signOut, onAuthStateChanged, signInWithCustomToken, signInAnonymously } from "firebase/auth";
import { getFirestore, doc, getDoc, setDoc, collection, onSnapshot, updateDoc, deleteDoc } from "firebase/firestore";

const generateUUID = () => crypto.randomUUID();

// Your web app's Firebase configuration
// For Firebase JS SDK v7.20.0 and later, measurementId is optional
const firebaseConfig = {
  apiKey: "AIzaSyAQsstd6Kgg20U9Y-Jkr-akYs0XRFfya2o",
  authDomain: "greenflow-erp.firebaseapp.com",
  projectId: "greenflow-erp",
  storageBucket: "greenflow-erp.firebasestorage.app",
  messagingSenderId: "501259647353",
  appId: "1:501259647353:web:e825cec3239b44888057a8",
  measurementId: "G-8BR8D0CH35"
};

import { getAnalytics } from "firebase/analytics";
const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
const appId = typeof __app_id !== 'undefined' ? __app_id : 'default-app-id';

const AuthContext = createContext(null);

const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      if (firebaseUser) {
        const userDocRef = doc(db, `artifacts/${appId}/public/data/users`, firebaseUser.uid);
        try {
          const userDocSnap = await getDoc(userDocRef);

          if (userDocSnap.exists()) {
            setUser({ ...firebaseUser, ...userDocSnap.data() });
          } else {
            const userRole = (firebaseUser.email === 'admin@greenflow.com' || firebaseUser.email === 'hr@greenflow.com') ? 'Admin' : 'Employee';
            await setDoc(userDocRef, { email: firebaseUser.email, role: userRole });
            setUser({ ...firebaseUser, email: firebaseUser.email, role: userRole });
          }
        } catch (error) {
          console.error("Error fetching user profile:", error);
          setUser(null);
        }
      } else {
        setUser(null);
      }
      setLoading(false);
    });

    const signInWithToken = async () => {
      if (typeof __initial_auth_token !== 'undefined' && __initial_auth_token) {
        try {
          await signInWithCustomToken(auth, __initial_auth_token);
        } catch (error) {
          console.error("Error signing in with custom token:", error);
          await signInAnonymously(auth);
        }
      } else {
        await signInAnonymously(auth);
      }
    };
    signInWithToken();

    return () => unsubscribe();
  }, []);

  const signIn = async (email, password) => {
    try {
      await signInWithEmailAndPassword(auth, email, password);
      return { success: true };
    } catch (error) {
      return { success: false, error: error.message };
    }
  };

  const logout = () => {
    signOut(auth);
  };

  return (
    <AuthContext.Provider value={{ user, signIn, logout, loading }}>
      {children}
    </AuthContext.Provider>
  );
};

const useAuth = () => useContext(AuthContext);

const employeeSchema = z.object({
  firstName: z.string().min(1, "First name is required."),
  lastName: z.string().min(1, "Last name is required."),
  email: z.string().email("Invalid email format.").min(1, "Email is required."),
  position: z.string().min(1, "Position is required."),
  department: z.string().min(1, "Department is required."),
  hireDate: z.date({
    required_error: "A hire date is required.",
  }),
});

const financeSchema = z.object({
  type: z.enum(['Expense', 'Income']),
  amount: z.coerce.number().min(1, "Amount must be greater than 0."),
  description: z.string().min(1, "Description is required."),
  carbonEmission: z.coerce.number().min(0, "Carbon emission cannot be negative."),
  date: z.date({
    required_error: "A date is required.",
  }),
});


const App = () => {
  const { user, logout, loading } = useAuth();
  const [employees, setEmployees] = useState([]);
  const [financeEntries, setFinanceEntries] = useState([]);
  const [page, setPage] = useState('dashboard');
  const [editingEmployee, setEditingEmployee] = useState(null);
  const [editingFinanceEntry, setEditingFinanceEntry] = useState(null);
  const [isHrDialogOpen, setIsHrDialogOpen] = useState(false);
  const [isFinanceDialogOpen, setIsFinanceDialogOpen] = useState(false);
  const [theme, setTheme] = useState('light');
  const [isDataLoading, setIsDataLoading] = useState(true);

  useEffect(() => {
    if (!user) {
      setIsDataLoading(false);
      return;
    }
    const employeesRef = collection(db, `artifacts/${appId}/public/data/employees`);
    const financeRef = collection(db, `artifacts/${appId}/public/data/financeEntries`);
    const usersRef = collection(db, `artifacts/${appId}/public/data/users`);

    const unsubscribeEmployees = onSnapshot(employeesRef, (snapshot) => {
      const data = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
      setEmployees(data);
    });

    const unsubscribeFinance = onSnapshot(financeRef, (snapshot) => {
      const data = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
      setFinanceEntries(data);
    });

    const unsubscribeUsers = onSnapshot(doc(usersRef, user.uid), (docSnap) => {
        if (docSnap.exists()) {
          setUser({ ...user, ...docSnap.data() });
        }
      });

    setIsDataLoading(false);

    return () => {
      unsubscribeEmployees();
      unsubscribeFinance();
      unsubscribeUsers();
    };
  }, [user, appId]);


  const hrFormMethods = useForm({
    resolver: zodResolver(employeeSchema),
    defaultValues: {
      firstName: "",
      lastName: "",
      email: "",
      position: "",
      department: "",
      hireDate: new Date(),
    },
  });

  const financeFormMethods = useForm({
    resolver: zodResolver(financeSchema),
    defaultValues: {
      type: "Expense",
      amount: 0,
      description: "",
      carbonEmission: 0,
      date: new Date(),
    },
  });

  const handleAddEmployee = async (data) => {
    try {
      await setDoc(doc(collection(db, `artifacts/${appId}/public/data/employees`)), data);
      setIsHrDialogOpen(false);
      hrFormMethods.reset();
    } catch (e) {
      console.error("Error adding document: ", e);
    }
  };

  const handleUpdateEmployee = async (data) => {
    try {
      const docRef = doc(db, `artifacts/${appId}/public/data/employees`, editingEmployee.id);
      await updateDoc(docRef, data);
      setIsHrDialogOpen(false);
      setEditingEmployee(null);
      hrFormMethods.reset();
    } catch (e) {
      console.error("Error updating document: ", e);
    }
  };

  const handleDeleteEmployee = async (id) => {
    try {
      await deleteDoc(doc(db, `artifacts/${appId}/public/data/employees`, id));
    } catch (e) {
      console.error("Error deleting document: ", e);
    }
  };

  const openHrEditDialog = (employee) => {
    setEditingEmployee(employee);
    hrFormMethods.reset({ ...employee, hireDate: new Date(employee.hireDate.seconds * 1000) });
    setIsHrDialogOpen(true);
  };
  
  const handleAddFinanceEntry = async (data) => {
    try {
      await setDoc(doc(collection(db, `artifacts/${appId}/public/data/financeEntries`)), data);
      setIsFinanceDialogOpen(false);
      financeFormMethods.reset();
    } catch (e) {
      console.error("Error adding document: ", e);
    }
  };

  const handleUpdateFinanceEntry = async (data) => {
    try {
      const docRef = doc(db, `artifacts/${appId}/public/data/financeEntries`, editingFinanceEntry.id);
      await updateDoc(docRef, data);
      setIsFinanceDialogOpen(false);
      setEditingFinanceEntry(null);
      financeFormMethods.reset();
    } catch (e) {
      console.error("Error updating document: ", e);
    }
  };

  const handleDeleteFinanceEntry = async (id) => {
    try {
      await deleteDoc(doc(db, `artifacts/${appId}/public/data/financeEntries`, id));
    } catch (e) {
      console.error("Error deleting document: ", e);
    }
  };
  
  const openFinanceEditDialog = (entry) => {
    setEditingFinanceEntry(entry);
    financeFormMethods.reset({ ...entry, date: new Date(entry.date.seconds * 1000) });
    setIsFinanceDialogOpen(true);
  };

  const toggleTheme = () => {
    setTheme(prevTheme => (prevTheme === 'light' ? 'dark' : 'light'));
    document.documentElement.classList.toggle('dark');
  };

  const renderPage = () => {
    if (loading || isDataLoading) {
      return (
        <div className="flex flex-col items-center justify-center min-h-[calc(100vh-64px)]">
          <svg className="animate-spin h-8 w-8 text-green-500" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
          </svg>
          <p className="mt-4 text-lg">Loading...</p>
        </div>
      );
    }

    if (!user || user.isAnonymous) {
      return <LoginPage />;
    }

    switch (page) {
      case 'dashboard':
        return <DashboardPage setPage={setPage} employees={employees} financeEntries={financeEntries} />;
      case 'hr':
        return (
          <HrManagementPage
            employees={employees}
            onAddEmployee={handleAddEmployee}
            onUpdateEmployee={handleUpdateEmployee}
            onDeleteEmployee={handleDeleteEmployee}
            onOpenEditDialog={openHrEditDialog}
            editingEmployee={editingEmployee}
            setEditingEmployee={setEditingEmployee}
            isDialogOpen={isHrDialogOpen}
            setIsDialogOpen={setIsHrDialogOpen}
            formMethods={hrFormMethods}
          />
        );
      case 'finance':
        return (
          <FinancePage
            financeEntries={financeEntries}
            onAddFinanceEntry={handleAddFinanceEntry}
            onUpdateFinanceEntry={handleUpdateFinanceEntry}
            onDeleteFinanceEntry={handleDeleteFinanceEntry}
            onOpenEditDialog={openFinanceEditDialog}
            editingFinanceEntry={editingFinanceEntry}
            setEditingFinanceEntry={setEditingFinanceEntry}
            isDialogOpen={isFinanceDialogOpen}
            setIsDialogOpen={setIsFinanceDialogOpen}
            formMethods={financeFormMethods}
          />
        );
      default:
        return <DashboardPage setPage={setPage} employees={employees} financeEntries={financeEntries} />;
    }
  };

  return (
    <div className="flex flex-col min-h-screen bg-gray-100 dark:bg-gray-950 text-gray-900 dark:text-gray-100 transition-colors duration-300">
      <header className="bg-white dark:bg-gray-900 shadow-sm p-4 flex justify-between items-center sticky top-0 z-50">
        <h1 className="text-2xl font-bold text-green-600 dark:text-green-400">GreenFlow ERP</h1>
        {user && (
          <nav className="flex items-center space-x-2 sm:space-x-4">
            <Button variant="ghost" onClick={() => setPage('dashboard')} className={`flex items-center space-x-2 ${page === 'dashboard' ? 'bg-gray-200 dark:bg-gray-700' : ''}`}>
              <LayoutDashboardIcon className="w-5 h-5" />
              <span className="hidden sm:inline">Dashboard</span>
            </Button>
            {user.role === 'Admin' && (
              <>
                <Button variant="ghost" onClick={() => setPage('hr')} className={`flex items-center space-x-2 ${page === 'hr' ? 'bg-gray-200 dark:bg-gray-700' : ''}`}>
                  <UsersIcon className="w-5 h-5" />
                  <span className="hidden sm:inline">HR Management</span>
                </Button>
                <Button variant="ghost" onClick={() => setPage('finance')} className={`flex items-center space-x-2 ${page === 'finance' ? 'bg-gray-200 dark:bg-gray-700' : ''}`}>
                  <DollarSignIcon className="w-5 h-5" />
                  <span className="hidden sm:inline">Finance</span>
                </Button>
              </>
            )}
            <Button variant="ghost" onClick={logout} className="flex items-center space-x-2">
              <LogOutIcon className="w-5 h-5" />
              <span className="hidden sm:inline">Logout</span>
            </Button>
            <Button variant="ghost" size="icon" onClick={toggleTheme} className="transition-transform transform-gpu hover:scale-110">
              {theme === 'light' ? <MoonIcon className="w-5 h-5" /> : <SunIcon className="w-5 h-5" />}
            </Button>
          </nav>
        )}
      </header>

      <main className="flex-1 p-4 sm:p-8">
        {renderPage()}
      </main>
    </div>
  );
};

const LoginPage = () => {
  const { signIn } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');

  const handleLogin = async (e) => {
    e.preventDefault();
    const result = await signIn(email, password);
    if (!result.success) {
      setError(result.error);
    }
  };

  return (
    <div className="flex justify-center items-center min-h-[calc(100vh-64px)]">
      <Card className="w-full max-w-sm">
        <CardHeader>
          <CardTitle className="text-2xl text-center font-bold">Login</CardTitle>
          <CardDescription className="text-center text-gray-500 dark:text-gray-400">Enter your email and password to access the ERP.</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleLogin}>
            <div className="grid gap-4">
              <div className="grid gap-2">
                <Label htmlFor="email">Email</Label>
                <Input
                  id="email"
                  type="email"
                  placeholder="admin@greenflow.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="password">Password</Label>
                <Input
                  id="password"
                  type="password"
                  placeholder="••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                />
              </div>
              {error && <div className="text-red-500 text-sm text-center">{error}</div>}
              <Button type="submit" className="w-full">Sign in</Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
};

const DashboardPage = ({ setPage, employees, financeEntries }) => {
  const { user } = useAuth();
  const getGreeting = () => {
    const hour = new Date().getHours();
    if (hour < 12) return 'Good morning';
    if (hour < 18) return 'Good afternoon';
    return 'Good evening';
  };

  const totalEmployees = employees.length;
  const totalExpenses = financeEntries
    .filter(e => e.type === 'Expense')
    .reduce((sum, entry) => sum + entry.amount, 0);
  const totalCarbon = financeEntries
    .filter(e => e.type === 'Expense')
    .reduce((sum, entry) => sum + entry.carbonEmission, 0);

  const monthlyData = financeEntries.reduce((acc, entry) => {
    const month = format(new Date(entry.date.seconds * 1000), 'MMM yy');
    if (!acc[month]) {
      acc[month] = { month, expenses: 0, carbon: 0, income: 0 };
    }
    if (entry.type === 'Expense') {
      acc[month].expenses += entry.amount;
      acc[month].carbon += entry.carbonEmission;
    } else {
      acc[month].income += entry.amount;
    }
    return acc;
  }, {});

  const chartData = Object.values(monthlyData);

  return (
    <div className="space-y-6">
      <h2 className="text-3xl sm:text-4xl font-extrabold tracking-tight">{getGreeting()}, {user?.email}!</h2>
      <p className="text-base sm:text-lg text-gray-500 dark:text-gray-400">Welcome to the GreenFlow ERP dashboard. Here's a quick overview of your system.</p>
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6">
        <Card className="hover:shadow-lg transition-shadow duration-300">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Employees</CardTitle>
            <UsersIcon className="h-4 w-4 text-gray-500 dark:text-gray-400" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{totalEmployees}</div>
            <p className="text-xs text-gray-500 dark:text-gray-400">Manage your team in the HR module</p>
          </CardContent>
        </Card>
        <Card className="hover:shadow-lg transition-shadow duration-300">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Expenses</CardTitle>
            <MinusIcon className="h-4 w-4 text-red-500 dark:text-red-400" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">${totalExpenses.toFixed(2)}</div>
            <p className="text-xs text-gray-500 dark:text-gray-400">View transactions in Finance</p>
          </CardContent>
        </Card>
        <Card className="hover:shadow-lg transition-shadow duration-300">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Carbon Footprint</CardTitle>
            <BarChartIcon className="h-4 w-4 text-green-500 dark:text-green-400" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{totalCarbon.toFixed(2)} kg CO₂</div>
            <p className="text-xs text-gray-500 dark:text-gray-400">Based on expense tracking</p>
          </CardContent>
        </Card>
        <Card className="hover:shadow-lg transition-shadow duration-300">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Income</CardTitle>
            <PlusIcon className="h-4 w-4 text-green-500 dark:text-green-400" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">${
              financeEntries
                .filter(e => e.type === 'Income')
                .reduce((sum, entry) => sum + entry.amount, 0).toFixed(2)
            }</div>
            <p className="text-xs text-gray-500 dark:text-gray-400">Total revenue this period</p>
          </CardContent>
        </Card>
      </div>

      <div className="bg-white dark:bg-gray-900 rounded-xl shadow-lg p-4 sm:p-6">
        <h3 className="text-xl sm:text-2xl font-bold mb-4">Financial Overview (Expenses & Carbon)</h3>
        <ResponsiveContainer width="100%" height={300}>
          <BarChart
            data={chartData}
            margin={{
              top: 5,
              right: 30,
              left: 20,
              bottom: 5,
            }}
          >
            <CartesianGrid strokeDasharray="3 3" />
            <XAxis dataKey="month" />
            <YAxis yAxisId="left" orientation="left" stroke="#ef4444" />
            <YAxis yAxisId="right" orientation="right" stroke="#10b981" />
            <Tooltip />
            <Legend />
            <Bar yAxisId="left" dataKey="expenses" fill="#ef4444" name="Total Expenses ($)" />
            <Bar yAxisId="right" dataKey="carbon" fill="#10b981" name="Carbon Emissions (kg)" />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
};

const HrManagementPage = ({
  employees,
  onAddEmployee,
  onUpdateEmployee,
  onDeleteEmployee,
  onOpenEditDialog,
  editingEmployee,
  setEditingEmployee,
  isDialogOpen,
  setIsDialogOpen,
  formMethods,
}) => {
  const { register, handleSubmit, control, formState: { errors }, reset } = formMethods;

  const onSubmit = (data) => {
    if (editingEmployee) {
      onUpdateEmployee(data);
    } else {
      onAddEmployee(data);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <h2 className="text-3xl sm:text-4xl font-extrabold tracking-tight">HR Management</h2>
        <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
          <DialogTrigger asChild>
            <Button onClick={() => { setEditingEmployee(null); reset(); }}>Add Employee</Button>
          </DialogTrigger>
          <DialogContent className="sm:max-w-[425px]">
            <DialogHeader>
              <DialogTitle>{editingEmployee ? "Edit Employee" : "Add Employee"}</DialogTitle>
              <DialogDescription>
                {editingEmployee ? "Update the employee's details." : "Fill in the details for the new employee."}
              </DialogDescription>
            </DialogHeader>
            <form onSubmit={handleSubmit(onSubmit)}>
              <div className="grid gap-4 py-4">
                <div className="grid grid-cols-4 items-center gap-4">
                  <Label htmlFor="firstName" className="text-right">First Name</Label>
                  <Input id="firstName" {...register("firstName")} className="col-span-3" />
                  {errors.firstName && <p className="col-span-4 text-red-500 text-xs text-right">{errors.firstName.message}</p>}
                </div>
                <div className="grid grid-cols-4 items-center gap-4">
                  <Label htmlFor="lastName" className="text-right">Last Name</Label>
                  <Input id="lastName" {...register("lastName")} className="col-span-3" />
                  {errors.lastName && <p className="col-span-4 text-red-500 text-xs text-right">{errors.lastName.message}</p>}
                </div>
                <div className="grid grid-cols-4 items-center gap-4">
                  <Label htmlFor="email" className="text-right">Email</Label>
                  <Input id="email" {...register("email")} className="col-span-3" />
                  {errors.email && <p className="col-span-4 text-red-500 text-xs text-right">{errors.email.message}</p>}
                </div>
                <div className="grid grid-cols-4 items-center gap-4">
                  <Label htmlFor="position" className="text-right">Position</Label>
                  <Input id="position" {...register("position")} className="col-span-3" />
                  {errors.position && <p className="col-span-4 text-red-500 text-xs text-right">{errors.position.message}</p>}
                </div>
                <div className="grid grid-cols-4 items-center gap-4">
                  <Label htmlFor="department" className="text-right">Department</Label>
                  <Input id="department" {...register("department")} className="col-span-3" />
                  {errors.department && <p className="col-span-4 text-red-500 text-xs text-right">{errors.department.message}</p>}
                </div>
                <div className="grid grid-cols-4 items-center gap-4">
                  <Label htmlFor="hireDate" className="text-right">Hire Date</Label>
                  <Controller
                    control={control}
                    name="hireDate"
                    render={({ field }) => (
                      <Popover>
                        <PopoverTrigger asChild>
                          <Button
                            variant={"outline"}
                            className="col-span-3 justify-start text-left font-normal"
                          >
                            <CalendarIcon className="mr-2 h-4 w-4" />
                            {field.value ? format(field.value, "PPP") : <span>Pick a date</span>}
                          </Button>
                        </PopoverTrigger>
                        <PopoverContent className="w-auto p-0">
                          <Calendar
                            mode="single"
                            selected={field.value}
                            onSelect={field.onChange}
                            initialFocus
                          />
                        </PopoverContent>
                      </Popover>
                    )}
                  />
                  {errors.hireDate && <p className="col-span-4 text-red-500 text-xs text-right">{errors.hireDate.message}</p>}
                </div>
              </div>
              <DialogFooter>
                <Button type="submit">{editingEmployee ? "Save Changes" : "Create Employee"}</Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      </div>

      <div className="bg-white dark:bg-gray-900 rounded-xl shadow-lg p-4 sm:p-6">
        <h3 className="text-xl sm:text-2xl font-bold mb-4">Employee Directory</h3>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Name</TableHead>
              <TableHead>Email</TableHead>
              <TableHead>Position</TableHead>
              <TableHead>Department</TableHead>
              <TableHead>Hire Date</TableHead>
              <TableHead>Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {employees.map((employee) => (
              <TableRow key={employee.id}>
                <TableCell className="font-medium">{employee.firstName} {employee.lastName}</TableCell>
                <TableCell>{employee.email}</TableCell>
                <TableCell>{employee.position}</TableCell>
                <TableCell>{employee.department}</TableCell>
                <TableCell>{format(new Date(employee.hireDate.seconds * 1000), "PPP")}</TableCell>
                <TableCell className="flex items-center space-x-2">
                  <Button variant="ghost" size="icon" className="text-blue-500 hover:bg-blue-100 dark:hover:bg-blue-900" onClick={() => onOpenEditDialog(employee)}>
                    <EditIcon className="h-4 w-4" />
                  </Button>
                  <Button variant="ghost" size="icon" className="text-red-500 hover:bg-red-100 dark:hover:bg-red-900" onClick={() => onDeleteEmployee(employee.id)}>
                    <Trash2Icon className="h-4 w-4" />
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  );
};

const FinancePage = ({
  financeEntries,
  onAddFinanceEntry,
  onUpdateFinanceEntry,
  onDeleteFinanceEntry,
  onOpenEditDialog,
  editingFinanceEntry,
  setEditingFinanceEntry,
  isDialogOpen,
  setIsDialogOpen,
  formMethods,
}) => {
  const { register, handleSubmit, control, formState: { errors }, reset, watch, setValue } = formMethods;

  const [recommendation, setRecommendation] = useState(null);
  const [isRecommendationLoading, setIsRecommendationLoading] = useState(false);
  const [isRecommendationDialogOpen, setIsRecommendationDialogOpen] = useState(false);

  const getRecommendation = async (entry) => {
    setIsRecommendationLoading(true);
    setRecommendation(null);
    try {
      const userQuery = `For the expense entry: "${entry.description}" of amount "${entry.amount}", with an estimated carbon emission of "${entry.carbonEmission}" kg CO₂. Provide a green recommendation to reduce the carbon footprint. The recommendation should be concise and actionable, and it should include a potential cost-saving or carbon-saving metric if possible. The response should be formatted as a short paragraph.`;
      const systemPrompt = "You are a sustainability consultant for a small business. Provide concise, actionable advice for reducing environmental impact on a given expense. Focus on practical, real-world alternatives.";
      const apiKey = "";
      const apiUrl = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-preview-05-20:generateContent?key=${apiKey}`;

      const payload = {
        contents: [{ parts: [{ text: userQuery }] }],
        tools: [{ "google_search": {} }],
        systemInstruction: {
          parts: [{ text: systemPrompt }]
        },
      };

      const response = await fetch(apiUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });

      const result = await response.json();
      const generatedText = result.candidates?.[0]?.content?.parts?.[0]?.text || "No recommendation could be generated at this time.";
      setRecommendation(generatedText);

    } catch (error) {
      console.error("Error calling Gemini API:", error);
      setRecommendation("An error occurred while generating the recommendation. Please try again.");
    } finally {
      setIsRecommendationLoading(false);
      setIsRecommendationDialogOpen(true);
    }
  };

  const onSubmit = (data) => {
    if (editingFinanceEntry) {
      onUpdateFinanceEntry(data);
    } else {
      onAddFinanceEntry(data);
    }
  };

  const entryType = watch("type");

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <h2 className="text-3xl sm:text-4xl font-extrabold tracking-tight">Finance Ledger</h2>
        <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
          <DialogTrigger asChild>
            <Button onClick={() => { setEditingFinanceEntry(null); reset(); }}>Add Entry</Button>
          </DialogTrigger>
          <DialogContent className="sm:max-w-[425px]">
            <DialogHeader>
              <DialogTitle>{editingFinanceEntry ? "Edit Finance Entry" : "Add Finance Entry"}</DialogTitle>
              <DialogDescription>
                {editingFinanceEntry ? "Update the financial transaction." : "Record a new financial transaction."}
              </DialogDescription>
            </DialogHeader>
            <form onSubmit={handleSubmit(onSubmit)}>
              <div className="grid gap-4 py-4">
                <div className="grid grid-cols-4 items-center gap-4">
                  <Label htmlFor="type" className="text-right">Type</Label>
                  <Controller
                    control={control}
                    name="type"
                    render={({ field }) => (
                      <Select onValueChange={(value) => { field.onChange(value); setValue("carbonEmission", 0); }} value={field.value}>
                        <SelectTrigger className="col-span-3">
                          <SelectValue placeholder="Select a type" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="Expense">Expense</SelectItem>
                          <SelectItem value="Income">Income</SelectItem>
                        </SelectContent>
                      </Select>
                    )}
                  />
                </div>
                <div className="grid grid-cols-4 items-center gap-4">
                  <Label htmlFor="amount" className="text-right">Amount ($)</Label>
                  <Input id="amount" type="number" step="0.01" {...register("amount")} className="col-span-3" />
                  {errors.amount && <p className="col-span-4 text-red-500 text-xs text-right">{errors.amount.message}</p>}
                </div>
                <div className="grid grid-cols-4 items-center gap-4">
                  <Label htmlFor="description" className="text-right">Description</Label>
                  <Input id="description" {...register("description")} className="col-span-3" />
                  {errors.description && <p className="col-span-4 text-red-500 text-xs text-right">{errors.description.message}</p>}
                </div>
                {entryType === "Expense" && (
                  <div className="grid grid-cols-4 items-center gap-4">
                    <Label htmlFor="carbonEmission" className="text-right">CO₂ (kg)</Label>
                    <Input id="carbonEmission" type="number" step="0.01" {...register("carbonEmission")} className="col-span-3" />
                    {errors.carbonEmission && <p className="col-span-4 text-red-500 text-xs text-right">{errors.carbonEmission.message}</p>}
                  </div>
                )}
                <div className="grid grid-cols-4 items-center gap-4">
                  <Label htmlFor="date" className="text-right">Date</Label>
                  <Controller
                    control={control}
                    name="date"
                    render={({ field }) => (
                      <Popover>
                        <PopoverTrigger asChild>
                          <Button
                            variant={"outline"}
                            className="col-span-3 justify-start text-left font-normal"
                          >
                            <CalendarIcon className="mr-2 h-4 w-4" />
                            {field.value ? format(field.value, "PPP") : <span>Pick a date</span>}
                          </Button>
                        </PopoverTrigger>
                        <PopoverContent className="w-auto p-0">
                          <Calendar
                            mode="single"
                            selected={field.value}
                            onSelect={field.onChange}
                            initialFocus
                          />
                        </PopoverContent>
                      </Popover>
                    )}
                  />
                  {errors.date && <p className="col-span-4 text-red-500 text-xs text-right">{errors.date.message}</p>}
                </div>
              </div>
              <DialogFooter>
                <Button type="submit">{editingFinanceEntry ? "Save Changes" : "Add Entry"}</Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      </div>

      <div className="bg-white dark:bg-gray-900 rounded-xl shadow-lg p-4 sm:p-6">
        <h3 className="text-xl sm:text-2xl font-bold mb-4">Financial Ledger</h3>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Type</TableHead>
              <TableHead>Amount</TableHead>
              <TableHead>Description</TableHead>
              <TableHead>CO₂ (kg)</TableHead>
              <TableHead>Date</TableHead>
              <TableHead>Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {financeEntries.map((entry) => (
              <TableRow key={entry.id}>
                <TableCell className="font-medium flex items-center">
                  {entry.type === 'Expense' ? <MinusIcon className="h-4 w-4 text-red-500 mr-2" /> : <PlusIcon className="h-4 w-4 text-green-500 mr-2" />}
                  {entry.type}
                </TableCell>
                <TableCell>{entry.amount}</TableCell>
                <TableCell>{entry.description}</TableCell>
                <TableCell>{entry.carbonEmission}</TableCell>
                <TableCell>{format(new Date(entry.date.seconds * 1000), "PPP")}</TableCell>
                <TableCell className="flex items-center space-x-2">
                  <Button variant="ghost" size="icon" className="text-blue-500 hover:bg-blue-100 dark:hover:bg-blue-900" onClick={() => onOpenEditDialog(entry)}>
                    <EditIcon className="h-4 w-4" />
                  </Button>
                  <Button variant="ghost" size="icon" className="text-red-500 hover:bg-red-100 dark:hover:bg-red-900" onClick={() => onDeleteFinanceEntry(entry.id)}>
                    <Trash2Icon className="h-4 w-4" />
                  </Button>
                  {entry.type === 'Expense' && (
                    <Button variant="ghost" className="text-green-500 hover:text-green-600" onClick={() => getRecommendation(entry)} disabled={isRecommendationLoading}>
                      <BotIcon className="w-4 h-4 mr-1"/>
                      ✨ AI Insight
                    </Button>
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      <Dialog open={isRecommendationDialogOpen} onOpenChange={setIsRecommendationDialogOpen}>
        <DialogContent className="sm:max-w-[425px]">
          <DialogHeader>
            <DialogTitle>Green Recommendation</DialogTitle>
            <DialogDescription>
              AI-powered insights to help you reduce your carbon footprint.
            </DialogDescription>
          </DialogHeader>
          <div className="py-4">
            {isRecommendationLoading ? (
              <div className="flex items-center justify-center p-8">
                <svg className="animate-spin h-5 w-5 mr-3 text-green-500" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                </svg>
                <span>Generating a recommendation...</span>
              </div>
            ) : (
              <p className="text-sm">{recommendation}</p>
            )}
          </div>
          <DialogFooter>
            <Button onClick={() => setIsRecommendationDialogOpen(false)}>Close</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};


const Root = () => (
  <AuthProvider>
    <App />
  </AuthProvider>
);

export default Root;
