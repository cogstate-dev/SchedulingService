# Stage 1: Build
FROM mcr.microsoft.com/dotnet/sdk:10.0 AS build
WORKDIR /src
 
# Copy complete source code
COPY . .
 
# Restore dependencies
RUN dotnet restore SchedulingService/SchedulingService.Api/SchedulingService.Api.csproj
 
# Publish API
RUN dotnet publish SchedulingService/SchedulingService.Api/SchedulingService.Api.csproj -c Release -o /app/publish --no-restore
 
# Stage 2: Runtime
FROM mcr.microsoft.com/dotnet/aspnet:10.0 AS runtime
WORKDIR /app
 
COPY --from=build /app/publish .
 
ENV ASPNETCORE_URLS=http://+:8080
EXPOSE 8080
 
ENTRYPOINT ["dotnet", "SchedulingService.Api.dll"]
 