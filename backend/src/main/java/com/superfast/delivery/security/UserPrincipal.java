package com.superfast.delivery.security;

import com.superfast.delivery.entity.UserEntity;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.userdetails.UserDetails;

import java.util.ArrayList;
import java.util.Collection;
import java.util.List;
import java.util.Set;

public class UserPrincipal implements UserDetails {
    private final String id;
    private final String email;
    private final String phone;
    private final String fullName;
    private final String passwordHash;
    private final String role;
    private final String accountStatus;
    private final boolean superAdmin;
    private final Set<String> permissions;
    private final boolean mustChangePassword;
    private final String assignedHubId;
    private final String managedRegion;

    public UserPrincipal(UserEntity u) {
        this.id = u.getId();
        this.email = u.getEmail();
        this.phone = u.getPhone();
        this.fullName = u.getFullName();
        this.passwordHash = u.getPasswordHash();
        this.role = u.getRole();
        this.accountStatus = u.getAccountStatus();
        this.superAdmin = u.isSuperAdmin();
        this.permissions = PermissionCodec.parse(u.getPermissions());
        this.mustChangePassword = u.isMustChangePassword();
        this.assignedHubId = u.getAssignedHubId();
        this.managedRegion = u.getManagedRegion();
    }

    @Override
    public Collection<? extends GrantedAuthority> getAuthorities() {
        List<GrantedAuthority> auths = new ArrayList<>();
        auths.add(new SimpleGrantedAuthority("ROLE_" + role));
        if (superAdmin) {
            auths.add(new SimpleGrantedAuthority("ROLE_SUPER_ADMIN"));
            for (String p : PermissionConstants.ALL_PERMISSIONS) {
                auths.add(new SimpleGrantedAuthority("PERM_" + p));
            }
        } else {
            for (String p : permissions) {
                auths.add(new SimpleGrantedAuthority("PERM_" + p));
            }
        }
        return auths;
    }

    public boolean hasPermission(String perm) {
        return superAdmin || permissions.contains(perm);
    }

    public String getId() { return id; }
    public String getEmail() { return email; }
    public String getPhone() { return phone; }
    public String getFullName() { return fullName; }
    public String getRole() { return role; }
    public String getAccountStatus() { return accountStatus; }
    public boolean isSuperAdmin() { return superAdmin; }
    public Set<String> getPermissions() { return permissions; }
    public boolean isMustChangePassword() { return mustChangePassword; }
    public String getAssignedHubId() { return assignedHubId; }
    public String getManagedRegion() { return managedRegion; }

    @Override public String getPassword() { return passwordHash; }
    @Override public String getUsername() { return email; }
    @Override public boolean isAccountNonExpired() { return true; }
    @Override public boolean isAccountNonLocked() { return !"LOCKED".equals(accountStatus); }
    @Override public boolean isCredentialsNonExpired() { return true; }
    @Override public boolean isEnabled() { return "ACTIVE".equals(accountStatus); }
}
