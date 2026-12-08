import { TextField, InputAdornment } from "@mui/material";
import SearchIcon from "@mui/icons-material/Search";

// Ô tìm kiếm có biểu tượng kính lúp, dùng chung cho các trang danh sách
// Props: value, onChange (nhận chuỗi mới), placeholder, width
export default function SearchBox({ value, onChange, placeholder, width = 320 }) {
  return (
    <TextField
      size="small"
      placeholder={placeholder}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      sx={{ width, bgcolor: "background.paper" }}
      slotProps={{
        input: {
          startAdornment: (
            <InputAdornment position="start">
              <SearchIcon sx={{ fontSize: 20, color: "text.secondary" }} />
            </InputAdornment>
          ),
        },
      }}
    />
  );
}